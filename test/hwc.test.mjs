import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { ageAt, adultAllowed } from '../lib/policy.mjs';
import { qrSvg } from '../lib/qr.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const directory=mkdtempSync(join(tmpdir(),'hwc-test-'));
const port=4189,origin=`http://127.0.0.1:${port}`;
let server,db,leib,mia,noah,leo,stranger;
async function request(path,data,cookie,options={}) {
  const res=await fetch(origin+path,{method:data===undefined?'GET':'POST',headers:{...(data!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...options.headers},body:data===undefined?undefined:JSON.stringify(data),...options});
  let body;const text=await res.text();try{body=JSON.parse(text);}catch{body=text;}
  return {status:res.status,body,cookie:res.headers.get('set-cookie')?.split(';')[0],headers:res.headers};
}
async function login(name){const r=await request('/api/login',{email:`${name}@hwc.local`,password:'hello-hwc-2026'});assert.equal(r.status,200,JSON.stringify(r.body));return r.cookie;}
async function startServer() {
  server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),HWC_DATA_DIR:directory},stdio:['ignore','pipe','pipe']});
  await Promise.race([new Promise((res,rej)=>{server.stdout.on('data',d=>{if(String(d).includes('HWC is ready'))res();});server.on('error',rej);server.on('exit',code=>rej(new Error(`Server exited ${code}`)));}),new Promise((_,rej)=>{const timer=setTimeout(()=>rej(new Error('Startup timed out')),10000);timer.unref();})]);
}
before(async()=>{
  await startServer();
  db=new DatabaseSync(join(directory,'hwc.sqlite'));
  leib=await login('leib');mia=await login('mia');noah=await login('noah');leo=await login('leo');
  const account=await request('/api/signup',{name:'Outside Person',email:'outside@example.com',password:'a-very-long-test-password',dob:'1998-10-10'});assert.equal(account.status,200);stranger=account.cookie;
});
after(async()=>{
  db?.close();if(server&&server.exitCode===null){const exited=once(server,'exit');server.kill();await exited;}
  const safeRoot=resolve(tmpdir()),target=resolve(directory);assert.ok(target.startsWith(safeRoot+'\\')||target.startsWith(safeRoot+'/'));assert.ok(target.includes('hwc-test-'));rmSync(target,{recursive:true,force:true});
});
test('birthdays use exact date boundaries and adult verification fails closed',()=>{
  assert.equal(ageAt('2013-10-12',new Date('2026-10-11T12:00:00Z')),12);
  assert.equal(ageAt('2013-10-11',new Date('2026-10-11T12:00:00Z')),13);
  assert.equal(ageAt('2013-02-29'),-1);assert.equal(ageAt('broken'),-1);
  assert.equal(adultAllowed({dob:'2000-01-01',adult_verified:0}),false);
  assert.equal(adultAllowed({dob:'2012-04-19',adult_verified:1}),false);
});
test('signups reject children under the provisional minimum and ignore verification claims',async()=>{
  assert.equal((await request('/api/signup',{name:'Too Young',email:'young@example.com',password:'long-enough-password',dob:new Date().getUTCFullYear()+'-01-01'})).status,400);
  const r=await request('/api/signup',{name:'No Bypass',email:'bypass@example.com',password:'long-enough-password',dob:'1990-01-01',adult_verified:1});assert.equal(r.status,200);
  assert.equal((await request('/api/session',undefined,r.cookie)).body.user.adultVerified,false);
});
test('sessions require authentication, HttpOnly cookies, and same-origin writes',async()=>{
  assert.equal((await request('/api/bootstrap')).status,401);
  const r=await request('/api/login',{email:'leib@hwc.local',password:'hello-hwc-2026'});assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.match(r.headers.get('set-cookie'),/SameSite=Strict/);
  assert.equal((await request('/api/profile',{name:'Changed',bio:''},leib,{headers:{Cookie:leib,Origin:'https://unrelated.example','Content-Type':'application/json'}})).status,403);
  assert.equal((await request('/api/login',{email:'leib@hwc.local',password:'wrong-password'})).status,401);
});
test('private chats and the feed reject unrelated accounts',async()=>{
  assert.equal((await request('/api/chats/chat-mia',undefined,stranger)).status,404);
  assert.equal((await request('/api/chats/chat-mia/messages',{body:'Not a member'},stranger)).status,404);
  const data=(await request('/api/bootstrap',undefined,stranger)).body;assert.equal(data.posts.length,0);assert.equal(data.chats.length,0);
});
test('category and exact-person audiences protect posts, replies, threads and media',async()=>{
  const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3X0AAAAASUVORK5CYII=','base64');
  const upload=await fetch(origin+'/api/media',{method:'POST',headers:{Cookie:leib,'Content-Type':'image/png'},body:image});assert.equal(upload.status,201);const media=await upload.json();
  const post=await request('/api/posts',{body:'Family only',audience:{type:'category',category:'Family'},mediaId:media.id},leib);assert.equal(post.status,201);
  assert.equal((await request('/api/bootstrap',undefined,leo)).body.posts.some(p=>p.id===post.body.id),true);
  assert.equal((await request('/api/bootstrap',undefined,mia)).body.posts.some(p=>p.id===post.body.id),false);
  assert.equal((await request(`/api/posts/${post.body.id}/comments`,{body:'Sneaking in'},mia)).status,404);
  assert.equal((await request('/api/threads',{sourceType:'post',sourceId:post.body.id,title:'Private branch'},mia)).status,404);
  assert.equal((await request(media.url,undefined,mia)).status,404);assert.equal((await request(media.url,undefined,leo)).status,200);
  const exact=await request('/api/posts',{body:'Just for Mia',audience:{type:'people',ids:['mia']}},leib);assert.equal(exact.status,201);
  assert.equal((await request('/api/bootstrap',undefined,mia)).body.posts.some(p=>p.id===exact.body.id),true);
  assert.equal((await request('/api/bootstrap',undefined,noah)).body.posts.some(p=>p.id===exact.body.id),false);
  const personal=await request('/api/posts',{body:'A personal note',audience:{type:'self'}},leib);assert.equal((await request(`/api/posts/${personal.body.id}/like`,{},mia)).status,404);
});
test('every group member can revisit a message conversation and outsiders cannot',async()=>{
  const thread=await request('/api/threads',{sourceType:'message',sourceId:'m-weekend2',title:'Scenic route'},leib);assert.equal(thread.status,201);
  assert.equal((await request(`/api/chats/${thread.body.id}`,undefined,mia)).status,200);
  assert.equal((await request(`/api/chats/${thread.body.id}/messages`,{body:'Let’s take the long way'},noah)).status,201);
  assert.equal((await request(`/api/chats/${thread.body.id}`,undefined,leo)).status,404);
  const same=await request('/api/threads',{sourceType:'message',sourceId:'m-weekend2',title:'A duplicate'},mia);assert.equal(same.body.id,thread.body.id);
  assert.equal((await request('/api/threads',{sourceType:'message',sourceId:'m-mia',title:'Widen private access'},leib)).status,400);
});
test('post conversations dynamically inherit the original audience',async()=>{
  const post=await request('/api/posts',{body:'Friends discussion',audience:{type:'category',category:'Friends'}},leib);
  const thread=await request('/api/threads',{sourceType:'post',sourceId:post.body.id,title:'Planning'},mia);assert.equal(thread.status,201);
  assert.equal((await request(`/api/chats/${thread.body.id}`,undefined,noah)).status,200);
  await request('/api/contacts/noah',{category:'Other'},leib);
  assert.equal((await request(`/api/chats/${thread.body.id}`,undefined,noah)).status,404);
  await request('/api/contacts/noah',{category:'Friends'},leib);
});
test('adult content cannot be created by an unverified adult or child',async()=>{
  assert.equal((await request('/api/posts',{body:'18+',adult:true,audience:{type:'connections'}},leib)).status,403);
  assert.equal((await request('/api/posts',{body:'18+',adult:true,audience:{type:'connections'}},leo)).status,403);
  assert.equal((await request('/api/chats',{kind:'group',title:'Adults',members:['mia'],adult:true},leib)).status,403);
  assert.equal((await request('/api/media?adult=1',{},leo)).status,403);
});
test('trusted adult flags never expose restricted posts, threads or files to unverified or minor accounts, even family',async()=>{
  db.prepare("UPDATE users SET adult_verified=1 WHERE id IN ('mia','noah','leo')").run();
  // Trusted verification and explicit adult consent are separate requirements.
  assert.equal((await request('/api/preferences',{adultOptIn:true},mia)).status,200);
  assert.equal((await request('/api/preferences',{adultOptIn:true},noah)).status,200);
  assert.equal((await request('/api/preferences',{adultOptIn:true},leo)).status,403);
  // Explicitly connect the minor as family to prove family never overrides the restriction.
  db.prepare("INSERT INTO contacts VALUES('mia','leo','Family')").run();
  const file=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
  const up=await fetch(origin+'/api/media?adult=1',{method:'POST',headers:{Cookie:mia,'Content-Type':'image/png'},body:file});assert.equal(up.status,201);const media=await up.json();
  const post=await request('/api/posts',{body:'Restricted sample',adult:true,audience:{type:'connections'},mediaId:media.id},mia);assert.equal(post.status,201);
  const thread=await request('/api/threads',{sourceType:'post',sourceId:post.body.id,title:'Restricted conversation'},mia);assert.equal(thread.status,201);
  for(const cookie of [leib,leo,stranger]){
    assert.equal((await request('/api/bootstrap',undefined,cookie)).body.posts.some(p=>p.id===post.body.id),false);
    assert.equal((await request(`/api/chats/${thread.body.id}`,undefined,cookie)).status,404);
    assert.equal((await request(media.url,undefined,cookie)).status,404);
    assert.equal((await request(`/api/posts/${post.body.id}/comments`,{body:'Bypass'},cookie)).status,404);
  }
  assert.equal((await request('/api/bootstrap',undefined,noah)).body.posts.some(p=>p.id===post.body.id),true);
  assert.equal((await request(media.url,undefined,noah)).status,200);
  assert.equal((await request('/api/posts',{body:'Wrong rating',audience:{type:'connections'},mediaId:media.id},mia)).status,400);
  assert.equal((await request('/api/profile',{name:'Leib',bio:'',adult_verified:1},leib)).status,200);
  assert.equal((await request('/api/session',undefined,leib)).body.user.adultVerified,false);
});
test('polls allow one changeable vote per user and protect private results',async()=>{
  const post=await request('/api/posts',{body:'A choice',audience:{type:'people',ids:['mia']},poll:{question:'Tea or coffee?',options:['Tea','Coffee']}},leib);assert.equal(post.status,201);
  const p=(await request('/api/bootstrap',undefined,mia)).body.posts.find(p=>p.id===post.body.id).poll;
  assert.equal((await request(`/api/polls/${p.id}/vote`,{optionId:p.options[0].id},stranger)).status,404);
  await request(`/api/polls/${p.id}/vote`,{optionId:p.options[0].id},mia);await request(`/api/polls/${p.id}/vote`,{optionId:p.options[1].id},mia);
  const updated=(await request('/api/bootstrap',undefined,mia)).body.posts.find(p=>p.id===post.body.id).poll;assert.equal(updated.options.reduce((n,o)=>n+o.count,0),1);assert.equal(updated.voted,p.options[1].id);
  const invalid=await request('/api/posts',{body:'Rollback',audience:{type:'connections'},poll:{question:'Invalid',options:['Same','Same']}},leib);assert.equal(invalid.status,400);assert.equal(db.prepare("SELECT count(*) AS n FROM posts WHERE body='Rollback'").get().n,0);
});
test('QR invites are single-use, expiring, categorized and do not add group members',async()=>{
  const r=await request('/api/invites',{category:'Family'},leib);assert.equal(r.status,201);assert.match(r.body.svg,/<svg/);
  const token=new URL(r.body.url).searchParams.get('invite');assert.equal((await request(`/api/invites/${token}/accept`,{category:'Friends'},leib)).status,400);
  assert.equal((await request(`/api/invites/${token}/accept`,{category:'Neighbours'},stranger)).status,200);
  assert.equal((await request(`/api/invites/${token}/accept`,{category:'Friends'},stranger)).status,404);
  assert.equal(db.prepare("SELECT category FROM contacts WHERE owner='leib' AND target=(SELECT id FROM users WHERE email='outside@example.com')").get().category,'Family');
  assert.equal((await request('/api/bootstrap',undefined,stranger)).body.groups.length,0);
  const expired=await request('/api/invites',{category:'Friends'},leib);db.prepare('UPDATE invites SET expires=0 WHERE used=0').run();const et=new URL(expired.body.url).searchParams.get('invite');assert.equal((await request(`/api/invites/${et}`,undefined,mia)).status,404);
  assert.throws(()=>qrSvg('a'.repeat(107)),/too long/);
});
test('blocking hides direct chats, posts and conversations sourced from blocked people',async()=>{
  assert.equal((await request('/api/blocks',{target:'mia'},leib)).status,200);
  assert.equal((await request('/api/chats/chat-mia',undefined,leib)).status,404);
  assert.equal((await request('/api/chats/thread-hike',undefined,leib)).status,404);
  assert.equal((await request('/api/bootstrap',undefined,leib)).body.posts.some(p=>p.author.id==='mia'),false);
  assert.equal((await request('/api/chats/chat-weekend',undefined,leib)).body.messages.some(m=>m.author.id==='mia'),false);
  await request('/api/blocks',{target:'mia',unblock:true},leib);
});
test('reports persist locally, invalid uploads fail and master instructions stay below 8000 characters',async()=>{
  const r=await request('/api/reports',{targetType:'post',targetId:'p-hike',reason:'Test moderation report'},leib);assert.equal(r.status,201);assert.match(r.body.notice,/no staffed moderation/);assert.equal(db.prepare('SELECT reason FROM reports WHERE id=?').get(r.body.id).reason,'Test moderation report');
  const fake=await fetch(origin+'/api/media',{method:'POST',headers:{Cookie:leib,'Content-Type':'image/png'},body:'This is not a PNG image'});assert.equal(fake.status,400);
  const script=await fetch(origin+'/api/media',{method:'POST',headers:{Cookie:leib,'Content-Type':'image/svg+xml'},body:'<svg onload="alert(1)"/>'});assert.equal(script.status,400);
  assert.ok(readFileSync(join(root,'MASTER_INSTRUCTIONS.md'),'utf8').length<8000);assert.ok(readFileSync(join(root,'AGENTS.md'),'utf8').length<8000);
  const bootstrap=(await request('/api/bootstrap',undefined,leib)).body;assert.ok(bootstrap.contacts.every(c=>!('email' in c)&&!('dob' in c)&&!('password' in c)));
});
test('the QR encoder matches an independently verified reference matrix',()=>{
  // This fixture was compared cell-by-cell with Nayuki QR-Code-generator:
  // version 5, LOW, mask 0, byte mode, no error-correction boosting.
  const svg=qrSvg('http://localhost:4173/?invite=abcdefghijklmnop');
  assert.equal(createHash('sha256').update(svg).digest('hex'),'79060012c10b13f0daf86d81303fcf69ca2bb886fce9484389a03e435187bd3f');
});
test('accounts, sessions, posts and messages survive a server restart',async()=>{
  const created=await request('/api/chats/chat-mia/messages',{body:'Saved across restarts'},leib);assert.equal(created.status,201);
  const post=db.prepare("SELECT id FROM posts WHERE body='Family only'").get();
  const exited=once(server,'exit');server.kill();await exited;await startServer();
  const bootstrap=await request('/api/bootstrap',undefined,leib);assert.equal(bootstrap.status,200);assert.ok(bootstrap.body.posts.some(p=>p.id===post.id));
  const chat=await request('/api/chats/chat-mia',undefined,mia);assert.equal(chat.status,200);assert.ok(chat.body.messages.some(m=>m.id===created.body.id&&m.body==='Saved across restarts'));
});
