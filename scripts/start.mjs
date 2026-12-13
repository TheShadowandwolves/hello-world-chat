import {existsSync} from 'node:fs';
import {spawnSync,spawn} from 'node:child_process';
if(!existsSync(new URL('../dist/index.html',import.meta.url))){
 console.log('Preparing HWC for the first launch…');
 const check=spawnSync(process.execPath,['node_modules/typescript/bin/tsc','-b'],{stdio:'inherit'});if(check.status!==0)process.exit(check.status||1);
 const build=spawnSync(process.execPath,['node_modules/vite/bin/vite.js','build'],{stdio:'inherit'});if(build.status!==0)process.exit(build.status||1);
}
const server=spawn(process.execPath,['server.mjs'],{stdio:'inherit'});server.on('exit',code=>process.exit(code||0));for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.kill(signal));
