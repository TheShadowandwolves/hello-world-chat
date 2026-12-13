import {DatabaseSync,backup} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {constants,copyFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,realpathSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {basename,dirname,isAbsolute,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const hash=value=>createHash('sha256').update(value).digest('hex');
const quote=name=>'"'+name.replaceAll('"','""')+'"';
const encode=value=>typeof value==='bigint' ? {integer:value.toString()} : value instanceof Uint8Array ? {blob:Buffer.from(value).toString('base64')} : value;
export const canonical=values=>JSON.stringify(values.map(encode));
export const sortedHash=values=>hash(JSON.stringify([...values].sort()));

export function cliArguments(argv,allowed) {
  const result={};
  for(let index=0;index<argv.length;index+=2) {
    const key=argv[index],value=argv[index+1];
    if(!allowed.includes(key)||typeof value!=='string'||value.startsWith('--')||result[key]!==undefined)throw new Error('Invalid command arguments. See docs/BACKUP_RESTORE.md.');
    if(!isAbsolute(value))throw new Error('All file and directory arguments must be absolute paths.');
    result[key]=resolve(value);
  }
  return result;
}

export function openReadOnly(path) {
  if(!existsSync(path)||!statSync(path).isFile())throw new Error('A required database file is missing.');
  // Opening read-only retains SQLite WAL visibility without modifying the source.
  const db=new DatabaseSync(path,{readOnly:true,timeout:10000,readBigInts:true,defensive:true});
  db.exec('PRAGMA query_only=ON; BEGIN');
  if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok') {db.close();throw new Error('Database integrity check failed.');}
  return db;
}

export function tableRecords(db,name,columns) {
  const info=db.prepare(`PRAGMA table_info(${quote(name)})`).all();
  const available=new Set(info.map(column=>column.name));
  const selected=columns || info.map(column=>column.name);
  if(selected.some(column=>!available.has(column)))throw new Error('An original database column is missing.');
  const keys=info.filter(column=>Number(column.pk)>0).sort((a,b)=>Number(a.pk)-Number(b.pk)).map(column=>column.name);
  // HWC's tables have explicit primary keys. Reject unknown keyless tables rather than guessing an identity.
  if(!keys.length)throw new Error('A database table has no stable primary key.');
  const query=db.prepare(`SELECT ${selected.map(quote).join(',')} FROM ${quote(name)}`);
  const rows=[...query.iterate()].map(row=>({key:canonical(keys.map(key=>row[key])),value:canonical(selected.map(column=>row[column]))}));
  rows.sort((a,b)=>a.key.localeCompare(b.key,'en'));
  if(new Set(rows.map(row=>row.key)).size!==rows.length)throw new Error('Database identities are not unique.');
  return {columns:selected,keys,rows};
}

export function snapshot(db) {
  const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  return tables.map(({name})=>{
    const records=tableRecords(db,name);
    return {table:name,count:records.rows.length,columns:records.columns,keyColumns:records.keys,idsSha256:sortedHash(records.rows.map(row=>row.key)),originalValuesSha256:sortedHash(records.rows.map(row=>canonical([row.key,row.value])))};
  });
}

export function uploadRecords(directory) {
  if(!existsSync(directory))return [];
  if(!lstatSync(directory).isDirectory()||lstatSync(directory).isSymbolicLink())throw new Error('Uploads must be a real directory.');
  return readdirSync(directory).sort().map(name=>{
    const path=join(directory,name),stat=lstatSync(path);
    // The current HWC upload store is flat and immutable. Never follow an unexpected link.
    if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Unexpected upload entry; backup requires review.');
    return {name,bytes:stat.size,sha256:hash(readFileSync(path))};
  });
}

function removeStage(stage,parent) {
  const within=relative(parent,resolve(stage));
  if(!within||within.startsWith('..')||isAbsolute(within)||!basename(stage).startsWith('.hwc-backup-'))throw new Error('Refusing unexpected temporary cleanup path.');
  rmSync(stage,{recursive:true,force:true});
}

export async function backupData(sourceData,destination) {
  sourceData=realpathSync(sourceData);
  const sourcePath=join(sourceData,'hwc.sqlite'),parent=realpathSync(dirname(destination));
  destination=join(parent,basename(destination));
  const manifestPath=destination+'.manifest.json',uploadsPath=destination+'.uploads';
  if([destination,manifestPath,uploadsPath].some(existsSync))throw new Error('Backup destination or sibling artifacts already exist; refusing to overwrite.');
  const stage=mkdtempSync(join(parent,'.hwc-backup-'));let source,copy;
  try {
    source=new DatabaseSync(sourcePath,{readOnly:true,timeout:10000,defensive:true});
    // Native backup copies a consistent SQLite snapshot, including committed WAL data.
    // Never replace this with copying only hwc.sqlite while another connection is active.
    const pages=await backup(source,join(stage,'hwc.sqlite'),{rate:100});source.close();source=null;
    copy=openReadOnly(join(stage,'hwc.sqlite'));const tables=snapshot(copy);copy.close();copy=null;
    const uploads=uploadRecords(join(sourceData,'uploads'));
    const manifest={format:'hwc-preservation-v1',createdAt:new Date().toISOString(),sqlitePages:pages,sqliteSha256:hash(readFileSync(join(stage,'hwc.sqlite'))),tables,uploads:{count:uploads.length,bytes:uploads.reduce((sum,file)=>sum+file.bytes,0),idsSha256:sortedHash(uploads.map(file=>file.name)),filesSha256:sortedHash(uploads.map(file=>canonical([file.name,file.bytes,file.sha256])))}};
    // COPYFILE_EXCL and wx prevent overwriting even if the destination appeared after our initial check.
    copyFileSync(join(stage,'hwc.sqlite'),destination,constants.COPYFILE_EXCL);
    mkdirSync(uploadsPath,{mode:0o700});
    for(const file of uploads)copyFileSync(join(sourceData,'uploads',file.name),join(uploadsPath,file.name),constants.COPYFILE_EXCL);
    const copiedUploads=uploadRecords(uploadsPath);
    if(sortedHash(copiedUploads.map(file=>canonical([file.name,file.bytes,file.sha256])))!==manifest.uploads.filesSha256)throw new Error('An upload changed while copying; backup is incomplete.');
    // The manifest is the completion marker. It contains aggregate hashes, never private row values or file names.
    writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
    return {ok:true,sqlitePages:pages,tables:tables.map(table=>({table:table.table,count:table.count})),uploads:{count:manifest.uploads.count,bytes:manifest.uploads.bytes},manifestCreated:true};
  } finally {copy?.close();source?.close();removeStage(stage,parent);}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=cliArguments(process.argv.slice(2),['--source-data','--destination']);
    if(!args['--source-data']||!args['--destination'])throw new Error('Usage: node scripts/backup-data.mjs --source-data <absolute data directory> --destination <absolute new backup.sqlite>');
    console.log(JSON.stringify(await backupData(args['--source-data'],args['--destination']),null,2));
  } catch(error) {
    // Do not print SQLite rows, upload names, raw SQL or arbitrary native error details.
    console.error(JSON.stringify({ok:false,error:error.code ? `Backup failed (${error.code}). No existing backup was overwritten.` : error.message}));process.exitCode=1;
  }
}
