import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {canonical,cliArguments,openReadOnly,snapshot,sortedHash,tableRecords,uploadRecords} from './backup-data.mjs';

export function verifyPreservation(baselinePath,currentPath,baselineUploads=baselinePath+'.uploads',currentUploads=join(dirname(currentPath),'uploads')) {
  let baseline,current;
  try {
    baseline=openReadOnly(baselinePath);current=openReadOnly(currentPath);
    const before=snapshot(baseline),currentTables=new Set(current.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(table=>table.name)),results=[];
    for(const table of before) {
      if(!currentTables.has(table.table)) {results.push({table:table.table,beforeCount:table.count,currentCount:0,preservedCount:0,idsPreserved:false,originalValuesPreserved:false,originalColumnsPreserved:false});continue;}
      let oldRecords,newRecords;
      try {oldRecords=tableRecords(baseline,table.table,table.columns);newRecords=tableRecords(current,table.table,table.columns);}catch {results.push({table:table.table,beforeCount:table.count,idsPreserved:false,originalValuesPreserved:false,originalColumnsPreserved:false});continue;}
      const newByKey=new Map(newRecords.rows.map(row=>[row.key,row.value])),preserved=oldRecords.rows.filter(row=>newByKey.has(row.key)),unchanged=preserved.filter(row=>newByKey.get(row.key)===row.value);
      // Compare the original ID subset: later rows/tables/columns may be added without masking lost old rows.
      const idsPreserved=preserved.length===table.count&&sortedHash(preserved.map(row=>row.key))===table.idsSha256;
      const originalValuesPreserved=unchanged.length===table.count&&sortedHash(unchanged.map(row=>canonical([row.key,row.value])))===table.originalValuesSha256;
      results.push({table:table.table,beforeCount:table.count,currentCount:newRecords.rows.length,preservedCount:preserved.length,idsPreserved,originalValuesPreserved,originalColumnsPreserved:true});
    }
    const filesBefore=uploadRecords(baselineUploads),filesAfter=uploadRecords(currentUploads),afterByName=new Map(filesAfter.map(file=>[file.name,file]));
    const preservedFiles=filesBefore.filter(file=>{const next=afterByName.get(file.name);return next&&next.bytes===file.bytes&&next.sha256===file.sha256;});
    const uploadsPreserved=preservedFiles.length===filesBefore.length;
    // Validate the backup completion marker if present; hashes remain in private files and memory.
    let manifestVerified=null;
    if(existsSync(baselinePath+'.manifest.json')) {
      const manifest=JSON.parse(readFileSync(baselinePath+'.manifest.json','utf8'));
      manifestVerified=manifest.format==='hwc-preservation-v1'&&manifest.sqliteSha256===createHash('sha256').update(readFileSync(baselinePath)).digest('hex')&&manifest.tables.length===before.length&&manifest.tables.every(table=>before.some(actual=>actual.table===table.table&&actual.count===table.count&&actual.idsSha256===table.idsSha256&&actual.originalValuesSha256===table.originalValuesSha256))&&manifest.uploads.count===filesBefore.length&&manifest.uploads.filesSha256===sortedHash(filesBefore.map(file=>canonical([file.name,file.bytes,file.sha256])));
    }
    const ok=results.every(table=>table.idsPreserved&&table.originalValuesPreserved&&table.originalColumnsPreserved)&&uploadsPreserved&&manifestVerified!==false;
    return {ok,tables:results,uploads:{beforeCount:filesBefore.length,currentCount:filesAfter.length,preservedCount:preservedFiles.length,preserved:uploadsPreserved},manifestVerified,addedTables:[...currentTables].filter(name=>!name.startsWith('sqlite_')&&!before.some(table=>table.table===name)).sort()};
  } finally {current?.close();baseline?.close();}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=cliArguments(process.argv.slice(2),['--baseline','--current','--baseline-uploads','--current-uploads']);
    if(!args['--baseline']||!args['--current'])throw new Error('Usage: node scripts/verify-preservation.mjs --baseline <absolute backup.sqlite> --current <absolute current hwc.sqlite>');
    const result=verifyPreservation(args['--baseline'],args['--current'],args['--baseline-uploads'],args['--current-uploads']);console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;
  } catch(error) {console.error(JSON.stringify({ok:false,error:error.code ? `Preservation verification failed (${error.code}). No database was modified.` : error.message}));process.exitCode=1;}
}
