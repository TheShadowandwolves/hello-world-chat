import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LatestResult} from '../src/lib/latest.ts';
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
test('a slow old response cannot restore data removed by a newer permission response',async()=>{
 const loader=new LatestResult(),old=deferred(),current=deferred(),commits=[];
 const pending=loader.run(()=>old.promise,value=>commits.push(value));
 const latest=loader.run(()=>current.promise,value=>commits.push(value));
 current.resolve({posts:[]});assert.equal(await latest,true);
 old.resolve({posts:['previously-visible-private-post']});assert.equal(await pending,false);
 assert.deepEqual(commits,[{posts:[]}]);
});
test('logout invalidation prevents an in-flight request from restoring the previous account',async()=>{
 const loader=new LatestResult(),request=deferred();let account=null;
 const pending=loader.run(()=>request.promise,value=>{account=value;});loader.invalidate();request.resolve('previous-account');
 assert.equal(await pending,false);assert.equal(account,null);
});
test('an obsolete request failure cannot overwrite a successful current refresh',async()=>{
 const loader=new LatestResult(),old=deferred();let view='empty';
 const pending=loader.run(()=>old.promise,value=>{view=value;});
 await loader.run(async()=>'current',value=>{view=value;});old.reject(new Error('Old network failure'));
 assert.equal(await pending,false);assert.equal(view,'current');
});
