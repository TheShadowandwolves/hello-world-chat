import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {migrate} from '../lib/migrations.mjs';
import {adultAllowed} from '../lib/policy.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),directory=mkdtempSync(join(tmpdir(),'hwc-upgrade-'));
const port=4192,origin=`http://127.0.0.1:${port}`;
let server,db,leib,mia,noah,leo,outside;
async function request(path,input,cookie) {
  const response=await fetch(origin+path,{method:input===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(input===undefined?{}:{'Content-Type':'application/json'})},body:input===undefined?undefined:JSON.stringify(input)});
  const raw=await response.text();let body;try{body=JSON.parse(raw);}catch{body=raw;}
  return {status:response.status,body,cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
async function login(name) {const response=await request('/api/login',{email:`${name}@hwc.local`,password:'hello-hwc-2026'});assert.equal(response.status,200);return response.cookie;}
async function upload(cookie) {
  const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3X0AAAAASUVORK5CYII=','base64');
  const response=await fetch(origin+'/api/media',{method:'POST',headers:{Cookie:cookie,'Content-Type':'image/png'},body:image});assert.equal(response.status,201);return response.json();
}
before(async()=>{
  server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),HWC_DATA_DIR:directory,HWC_MINIMUM_AGE:'13'},stdio:['ignore','pipe','pipe']});
  let errors='';server.stderr.on('data',d=>{errors+=d;});
  await Promise.race([new Promise((done,reject)=>{server.stdout.on('data',d=>{if(String(d).includes('HWC is ready'))done();});server.on('error',reject);server.on('exit',code=>reject(new Error(`Server exited ${code}: ${errors}`)));}),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('Startup timed out')),10000);timer.unref();})]);
  db=new DatabaseSync(join(directory,'hwc.sqlite'));leib=await login('leib');mia=await login('mia');noah=await login('noah');leo=await login('leo');
  const signup=await request('/api/signup',{name:'Outside',email:'outside-upgrade@example.com',password:'long-test-password-2026',dob:'1990-01-01'});assert.equal(signup.status,200);outside=signup.cookie;
});
after(async()=>{
  db?.close();if(server&&server.exitCode===null){const exited=once(server,'exit');server.kill();await exited;}
  const target=resolve(directory),base=resolve(tmpdir());assert.ok(target.startsWith(base+'\\')||target.startsWith(base+'/'));assert.ok(target.includes('hwc-upgrade-'));rmSync(target,{recursive:true,force:true});
});

test('additive migration preserves legacy rows, makes consent default-off and is idempotent',()=>{
  const legacy=new DatabaseSync(':memory:');
  legacy.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,dob TEXT,adult_verified INTEGER);CREATE TABLE media(id TEXT PRIMARY KEY);CREATE TABLE groups(id TEXT PRIMARY KEY,name TEXT);CREATE TABLE members(group_id TEXT,user_id TEXT,PRIMARY KEY(group_id,user_id));CREATE TABLE chats(id TEXT PRIMARY KEY);CREATE TABLE messages(id TEXT PRIMARY KEY,chat_id TEXT,author TEXT,body TEXT,created TEXT);CREATE TABLE posts(id TEXT PRIMARY KEY,author TEXT,body TEXT,media_id TEXT,created TEXT);CREATE TABLE polls(id TEXT PRIMARY KEY);CREATE TABLE invites(token TEXT PRIMARY KEY);INSERT INTO users VALUES('u','Legacy','1990-01-01',1);INSERT INTO groups VALUES('g','Original');INSERT INTO members VALUES('g','u');INSERT INTO messages VALUES('m',NULL,'u','Keep this message','2026-01-01');INSERT INTO posts VALUES('p','u','Keep this post',NULL,'2026-01-01');`);
  migrate(legacy);migrate(legacy);
  assert.equal(legacy.prepare('SELECT body FROM messages WHERE id=?').get('m').body,'Keep this message');assert.equal(legacy.prepare('SELECT body FROM posts WHERE id=?').get('p').body,'Keep this post');
  assert.equal(legacy.prepare('SELECT adult_opt_in FROM users WHERE id=?').get('u').adult_opt_in,0);assert.equal(legacy.prepare('SELECT owner_id FROM groups WHERE id=?').get('g').owner_id,'u');assert.equal(legacy.prepare('SELECT role FROM members').get().role,'owner');assert.equal(legacy.prepare('SELECT count(*) AS n FROM schema_migrations').get().n,2);legacy.close();
});

test('trusted verification never substitutes for opt-in, and clients cannot assign verification',async()=>{
  db.prepare("UPDATE users SET adult_verified=1 WHERE id IN ('mia','leo')").run();
  assert.equal(adultAllowed(db.prepare("SELECT * FROM users WHERE id='mia'").get()),false);
  assert.equal((await request('/api/posts',{body:'Consent required',adult:true,audience:{type:'connections'}},mia)).status,403);
  assert.equal((await request('/api/preferences',{adultOptIn:true,adult_verified:1},leib)).status,403);
  assert.equal((await request('/api/preferences',{adultOptIn:true},leo)).status,403);
  assert.equal((await request('/api/preferences',{adultOptIn:true},mia)).status,200);
  const created=await request('/api/posts',{body:'Opt-in restricted',adult:true,audience:{type:'connections'}},mia);assert.equal(created.status,201);
  assert.equal((await request(`/api/posts/${created.body.id}`,undefined,leib)).status,404);
  const session=(await request('/api/session',undefined,mia)).body.user;assert.equal(session.adultVerified,true);assert.equal(session.adultOptIn,true);assert.equal(session.adultEnabled,true);
  assert.equal((await request('/api/preferences',{adultOptIn:false},mia)).status,200);
  assert.equal((await request(`/api/posts/${created.body.id}`,undefined,mia)).status,404);
});

test('blocking removes known shared-group message attachment, poll and notification access',async()=>{
  const media=await upload(mia),message=await request('/api/chats/chat-weekend/messages',{body:'Known private attachment',mediaId:media.id,poll:{question:'Pick one?',options:['A','B']}},mia);assert.equal(message.status,201);
  const before=(await request('/api/chats/chat-weekend',undefined,leib)).body.messages.find(m=>m.id===message.body.id);assert.ok(before.poll);
  assert.equal((await request(media.url,undefined,leib)).status,200);
  assert.equal((await request('/api/blocks',{target:'mia'},leib)).status,200);
  assert.equal((await request(media.url,undefined,leib)).status,404);
  assert.equal((await request(`/api/messages/${message.body.id}`,undefined,leib)).status,404);
  assert.equal((await request(`/api/polls/${before.poll.id}/vote`,{optionId:before.poll.options[0].id},leib)).status,404);
  assert.equal((await request('/api/chats/chat-weekend',undefined,leib)).body.messages.some(m=>m.id===message.body.id),false);
  assert.equal((await request('/api/notifications',undefined,leib)).body.notifications.some(n=>n.body==='Known private attachment'),false);
  await request('/api/blocks',{target:'mia',unblock:true},leib);
});

test('replies, reactions, author edits, read receipts, search and soft-deletion share permissions',async()=>{
  const created=await request('/api/chats/chat-mia/messages',{body:'Find this special phrase',replyTo:'m-mia'},leib);assert.equal(created.status,201);const id=created.body.id;
  assert.equal((await request(`/api/messages/${id}`,undefined,mia)).body.message.body,'Find this special phrase');assert.equal((await request(`/api/messages/${id}`,undefined,outside)).status,404);
  assert.equal((await request('/api/chats/chat-mia/messages',{body:'Cross-chat reply',replyTo:'m-family'},leib)).status,400);
  assert.equal((await request(`/api/messages/${id}/edit`,{body:'Wrong author'},mia)).status,403);
  assert.equal((await request(`/api/messages/${id}/reaction`,{emoji:'❤️'},mia)).status,200);
  let message=(await request('/api/chats/chat-mia?q=special%20phrase',undefined,leib)).body.messages.find(m=>m.id===id);assert.equal(message.replyTo.id,'m-mia');assert.deepEqual(message.reactions,[{emoji:'❤️',count:1,mine:false}]);
  assert.equal((await request(`/api/messages/${id}/edit`,{body:'Edited special phrase'},leib)).status,200);
  await request('/api/chats/chat-mia/read',{},mia);message=(await request('/api/chats/chat-mia',undefined,leib)).body.messages.find(m=>m.id===id);assert.equal(message.delivery,'read');assert.ok(message.editedAt);
  assert.equal((await request('/api/chats/chat-mia',undefined,mia)).body.chat.unreadCount,0);
  assert.equal((await request(`/api/messages/${id}/delete`,{},leib)).status,200);message=(await request('/api/chats/chat-mia',undefined,mia)).body.messages.find(m=>m.id===id);assert.equal(message.deleted,true);assert.equal(message.body,'');assert.equal(message.media,null);assert.equal(message.poll,null);assert.deepEqual(message.reactions,[]);
  assert.equal((await request(`/api/messages/${id}/reaction`,{emoji:'❤️'},mia)).status,404);
  assert.equal((await request(`/api/messages/${id}`,undefined,mia)).body.message.deleted,true);
});

test('message edit windows, typing expiry and stable page cursors are enforced',async()=>{
  const old=await request('/api/chats/chat-mia/messages',{body:'Old editable'},leib);db.prepare('UPDATE messages SET created=? WHERE id=?').run(new Date(Date.now()-25*3600000).toISOString(),old.body.id);assert.equal((await request(`/api/messages/${old.body.id}/edit`,{body:'Too late'},leib)).status,403);
  assert.equal((await request('/api/chats/chat-mia/typing',{typing:true},leib)).status,200);assert.ok((await request('/api/chats/chat-mia',undefined,mia)).body.typing.some(p=>p.id==='leib'));
  db.prepare("UPDATE chat_typing SET expires=0 WHERE user_id='leib'").run();assert.equal((await request('/api/chats/chat-mia',undefined,mia)).body.typing.length,0);
  const page=(await request('/api/chats/chat-mia?limit=1',undefined,mia)).body;assert.equal(page.messages.length,1);assert.ok(page.nextCursor);const older=(await request(`/api/chats/chat-mia?limit=1&before=${encodeURIComponent(page.nextCursor)}`,undefined,mia)).body;assert.equal(older.messages.length,1);assert.notEqual(page.messages[0].id,older.messages[0].id);
  assert.equal((await request('/api/chats/chat-mia?limit=1000',undefined,mia)).status,400);assert.equal((await request('/api/feed?before=broken',undefined,leib)).status,400);
  // More than one SQL batch of inaccessible posts must not create an empty or leaky page.
  const outsiderId=db.prepare("SELECT id FROM users WHERE email='outside-upgrade@example.com'").get().id;
  const future=new Date(Date.now()+60000).toISOString();
  for(let index=0;index<105;index++)db.prepare("INSERT INTO posts(id,author,body,audience,adult,created) VALUES(?,?,?,'{\"type\":\"self\"}',0,?)").run(`hidden-${index}`,outsiderId,'Never leak this',future);
  const feed=(await request('/api/feed?limit=2',undefined,leib)).body;assert.equal(feed.posts.length,2);assert.ok(feed.posts.every(p=>p.author.id!==outsiderId));
  const next=(await request(`/api/feed?limit=2&before=${encodeURIComponent(feed.nextCursor)}`,undefined,leib)).body;assert.ok(next.posts.every(p=>!feed.posts.some(previous=>previous.id===p.id)));
});

test('mixed post media retain access controls and deletion revokes derived conversations',async()=>{
  const a=await upload(leib),b=await upload(leib),created=await request('/api/posts',{body:'Mixed album',audience:{type:'people',ids:['mia']},mediaIds:[a.id,b.id]},leib);assert.equal(created.status,201);
  const id=created.body.id;let post=(await request(`/api/posts/${id}`,undefined,mia)).body.post;assert.equal(post.mediaItems.length,2);assert.equal(post.media.id,a.id);assert.equal((await request(b.url,undefined,noah)).status,404);
  assert.equal((await request(`/api/posts/${id}/edit`,{body:'No permission'},mia)).status,403);assert.equal((await request(`/api/posts/${id}/edit`,{body:'Edited album',audience:{type:'connections'}},leib)).status,200);
  assert.equal((await request(`/api/posts/${id}`,undefined,noah)).status,404);
  const thread=await request('/api/threads',{sourceType:'post',sourceId:id,title:'Album discussion'},mia);assert.equal(thread.status,201);
  await request(`/api/posts/${id}/delete`,{},leib);assert.equal((await request(`/api/posts/${id}`,undefined,mia)).status,404);assert.equal((await request(`/api/chats/${thread.body.id}`,undefined,mia)).status,404);assert.equal((await request(b.url,undefined,mia)).status,404);
});

test('group permissions revoke inherited chats immediately and protect owner/admin roles',async()=>{
  const created=await request('/api/chats',{kind:'group',title:'Managed group',members:['mia','noah'],description:'Our plans'},leib);assert.equal(created.status,201);const id=created.body.id;
  assert.equal((await request(`/api/groups/${id}`,{name:'No authority'},mia)).status,403);
  assert.equal((await request(`/api/groups/${id}/members`,{members:['mia','noah'],role:'admin'},leib)).status,200);
  assert.equal((await request(`/api/groups/${id}/members/noah/remove`,{},mia)).status,403);
  assert.equal((await request(`/api/groups/${id}/members`,{members:['noah'],role:'member'},mia)).status,403);
  assert.equal((await request(`/api/groups/${id}`,{description:'Updated plans'},mia)).status,200);
  const msg=await request(`/api/chats/${id}/messages`,{body:'Start here'},leib),thread=await request('/api/threads',{sourceType:'message',sourceId:msg.body.id,title:'Detail'},noah);assert.equal(thread.status,201);
  await request(`/api/messages/${msg.body.id}/delete`,{},leib);const context=(await request(`/api/chats/${thread.body.id}`,undefined,noah)).body;assert.equal(context.source.deleted,true);assert.equal(context.source.body,'');assert.equal(context.chat.title,'Conversation from a deleted message');
  assert.equal((await request(`/api/groups/${id}/members/noah/remove`,{},leib)).status,200);assert.equal((await request(`/api/chats/${thread.body.id}`,undefined,noah)).status,404);
  assert.equal((await request(`/api/groups/${id}/leave`,{},leib)).status,400);assert.equal((await request(`/api/groups/${id}/leave`,{transferTo:'mia'},leib)).status,200);
  const group=(await request(`/api/groups/${id}`,undefined,mia)).body.group;assert.equal(group.ownerId,'mia');assert.equal(group.role,'owner');assert.equal(group.description,'Updated plans');assert.equal((await request(`/api/groups/${id}`,undefined,leib)).status,404);
});

test('notification preferences, current authorization and owner-only read operations persist',async()=>{
  await request('/api/groups/weekend/notifications',{muted:true},mia);const groupBefore=db.prepare("SELECT count(*) AS n FROM notifications WHERE recipient='mia'").get().n;
  await request('/api/chats/chat-weekend/messages',{body:'Muted group message'},leib);assert.equal(db.prepare("SELECT count(*) AS n FROM notifications WHERE recipient='mia'").get().n,groupBefore);assert.equal((await request('/api/groups/weekend',undefined,mia)).body.group.notificationMuted,true);
  await request('/api/groups/weekend/notifications',{muted:false},mia);
  await request('/api/preferences',{theme:'dark',notifications:{messages:false}},mia);const before=db.prepare("SELECT count(*) AS n FROM notifications WHERE recipient='mia'").get().n;
  await request('/api/chats/chat-mia/messages',{body:'Muted message'},leib);assert.equal(db.prepare("SELECT count(*) AS n FROM notifications WHERE recipient='mia'").get().n,before);
  await request('/api/preferences',{notifications:{messages:true}},mia);await request('/api/chats/chat-mia/messages',{body:'Visible notification'},leib);
  let list=(await request('/api/notifications',undefined,mia)).body;const entry=list.notifications.find(n=>n.body==='Visible notification');assert.ok(entry);assert.ok(list.unreadCount>0);
  await request('/api/notifications/read',{ids:[entry.id]},leib);assert.equal(db.prepare('SELECT read_at FROM notifications WHERE id=?').get(entry.id).read_at,null);
  await request('/api/notifications/read',{ids:[entry.id]},mia);assert.ok(db.prepare('SELECT read_at FROM notifications WHERE id=?').get(entry.id).read_at);
  await request('/api/notifications/read-all',{},mia);assert.equal((await request('/api/notifications',undefined,mia)).body.unreadCount,0);assert.equal((await request('/api/preferences',undefined,mia)).body.theme,'dark');
});

test('notification preference inputs reject unknown, inherited and non-boolean keys',async()=>{
  for(const notifications of [null,[],{unknown:true},{constructor:true},{toString:false},{['__proto__']:true},{messages:'yes'}])assert.equal((await request('/api/preferences',{notifications},leib)).status,400);
  const settings=(await request('/api/preferences',undefined,leib)).body.notifications;assert.deepEqual(Object.keys(settings).sort(),['comments','connections','conversations','groupActivity','messages','reactions'].sort());
});

test('revocation and connection removal invalidate access without adding group memberships',async()=>{
  const invite=await request('/api/invites',{category:'Family',expiresHours:2},leib);assert.equal(invite.status,201);const id=invite.body.id,token=new URL(invite.body.url).searchParams.get('invite');
  assert.ok((await request('/api/invites',undefined,leib)).body.invites.some(i=>i.id===id));assert.equal((await request(`/api/invites/${id}/revoke`,{},mia)).status,404);assert.equal((await request(`/api/invites/${id}/revoke`,{},leib)).status,200);assert.equal((await request(`/api/invites/${token}/accept`,{category:'Friends'},outside)).status,404);
  const next=await request('/api/invites',{category:'Friends'},leib),nextToken=new URL(next.body.url).searchParams.get('invite');assert.equal((await request(`/api/invites/${nextToken}/accept`,{category:'Friends'},outside)).status,200);
  const outsiderId=(await request('/api/session',undefined,outside)).body.user.id,post=await request('/api/posts',{body:'Connection dependent',audience:{type:'people',ids:[outsiderId]}},leib);assert.equal((await request(`/api/posts/${post.body.id}`,undefined,outside)).status,200);
  await request(`/api/contacts/${outsiderId}/remove`,{},leib);assert.equal((await request(`/api/posts/${post.body.id}`,undefined,outside)).status,404);assert.equal((await request('/api/bootstrap',undefined,outside)).body.groups.length,0);
});

test('poll deadlines reject late votes and profile visibility protects photo bytes',async()=>{
  const created=await request('/api/chats/chat-weekend/messages',{body:'Deadline poll',poll:{question:'Now?',options:['Yes','No'],closesAt:new Date(Date.now()+60000).toISOString()}},leib);assert.equal(created.status,201);const message=(await request('/api/chats/chat-weekend',undefined,mia)).body.messages.find(m=>m.id===created.body.id);
  db.prepare('UPDATE polls SET closes_at=? WHERE id=?').run(new Date(Date.now()-1000).toISOString(),message.poll.id);assert.equal((await request(`/api/polls/${message.poll.id}/vote`,{optionId:message.poll.options[0].id},mia)).status,409);
  const photo=await upload(leib);assert.equal((await request('/api/profile',{name:'Leib',bio:'Private bio',photoMediaId:photo.id,profileVisibility:'private'},leib)).status,200);let person=(await request('/api/bootstrap',undefined,mia)).body.contacts.find(p=>p.id==='leib');assert.equal(person.bio,'');assert.equal(person.photo,null);assert.equal((await request(photo.url,undefined,mia)).status,404);
  await request('/api/profile',{name:'Leib',bio:'Visible bio',profileVisibility:'connections'},leib);person=(await request('/api/bootstrap',undefined,mia)).body.contacts.find(p=>p.id==='leib');assert.equal(person.bio,'Visible bio');assert.equal(person.photo.id,photo.id);assert.equal((await request(photo.url,undefined,mia)).status,200);assert.equal((await request(photo.url,undefined,outside)).status,404);
});

test('deployment age eligibility is configurable and also applies to existing accounts',async()=>{
  const agePort=4193,ageOrigin=`http://127.0.0.1:${agePort}`;
  const instance=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(agePort),HWC_DATA_DIR:join(directory,'minimum-age'),HWC_MINIMUM_AGE:'16',HWC_DEMO:'0'},stdio:['ignore','pipe','pipe']});
  try {
    await Promise.race([new Promise((done,reject)=>{instance.stdout.on('data',d=>{if(String(d).includes('HWC is ready'))done();});instance.on('error',reject);instance.on('exit',code=>reject(new Error(`Age server exited ${code}`)));}),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('Age server timed out')),10000);timer.unref();})]);
    const settings=await (await fetch(ageOrigin+'/api/session')).json();assert.equal(settings.minimumAge,16);assert.equal(settings.demoEnabled,false);
    const login=await fetch(ageOrigin+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'leo@hwc.local',password:'hello-hwc-2026'})});assert.equal(login.status,403);await login.text();
    const signup=await fetch(ageOrigin+'/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Too young here',email:'jurisdiction@example.com',password:'long-test-password-2026',dob:`${new Date().getUTCFullYear()-14}-01-01`})});assert.equal(signup.status,400);await signup.text();
  } finally {if(instance.exitCode===null){const exited=once(instance,'exit');instance.kill();await exited;}}
});
