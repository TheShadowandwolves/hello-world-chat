import {build} from 'esbuild';
import {spawnSync} from 'node:child_process';
import {mkdirSync,rmSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const cache=resolve(root,'.test-cache');
if(!cache.startsWith(root+'\\')&&!cache.startsWith(root+'/'))throw new Error('Unexpected test output directory.');
mkdirSync(cache,{recursive:true});
try{
 await build({entryPoints:[resolve(root,'test/frontend.test.tsx')],outfile:resolve(cache,'frontend.test.mjs'),bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',loader:{'.css':'empty'},logLevel:'warning'});
 const result=spawnSync(process.execPath,['--test',resolve(cache,'frontend.test.mjs')],{cwd:root,stdio:'inherit'});
 if(result.error)throw result.error;process.exitCode=result.status??1;
}finally{rmSync(cache,{recursive:true,force:true});}
