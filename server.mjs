import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ageAt, adultAllowed, postAllowed, chatAllowed, messageAllowed } from './lib/policy.mjs';
import { qrSvg } from './lib/qr.mjs';
import { migrate } from './lib/migrations.mjs';
import { createUpgrade } from './lib/upgrade.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(process.env.HWC_DATA_DIR || join(ROOT, 'data'));
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const MINIMUM_AGE = Number(process.env.HWC_MINIMUM_AGE || 13);
if (!Number.isInteger(MINIMUM_AGE) || MINIMUM_AGE < 13 || MINIMUM_AGE > 21) throw new Error('HWC_MINIMUM_AGE must be an integer from 13 to 21.');
if (HOST !== '127.0.0.1' && HOST !== 'localhost' && !process.env.APP_ORIGIN) throw new Error('Set APP_ORIGIN when binding beyond localhost.');
mkdirSync(join(DATA, 'uploads'), { recursive: true });
const db = new DatabaseSync(join(DATA, 'hwc.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,dob TEXT NOT NULL,adult_verified INTEGER NOT NULL DEFAULT 0,avatar TEXT,color TEXT,bio TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS contacts(owner TEXT REFERENCES users(id),target TEXT REFERENCES users(id),category TEXT NOT NULL,PRIMARY KEY(owner,target));
CREATE TABLE IF NOT EXISTS groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,emoji TEXT,adult INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS members(group_id TEXT REFERENCES groups(id),user_id TEXT REFERENCES users(id),PRIMARY KEY(group_id,user_id));
CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,title TEXT NOT NULL,kind TEXT NOT NULL,group_id TEXT REFERENCES groups(id),source_type TEXT,source_id TEXT,adult INTEGER DEFAULT 0,created TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS chat_source ON chats(source_type,source_id) WHERE source_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS chat_members(chat_id TEXT REFERENCES chats(id),user_id TEXT REFERENCES users(id),PRIMARY KEY(chat_id,user_id));
CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,owner TEXT REFERENCES users(id),mime TEXT NOT NULL,path TEXT NOT NULL,adult INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY,author TEXT REFERENCES users(id),body TEXT NOT NULL,audience TEXT NOT NULL,adult INTEGER NOT NULL DEFAULT 0,media_id TEXT REFERENCES media(id),created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,chat_id TEXT REFERENCES chats(id),author TEXT REFERENCES users(id),body TEXT NOT NULL,media_id TEXT REFERENCES media(id),created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS comments(id TEXT PRIMARY KEY,post_id TEXT REFERENCES posts(id),author TEXT REFERENCES users(id),body TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS likes(post_id TEXT REFERENCES posts(id),user_id TEXT REFERENCES users(id),PRIMARY KEY(post_id,user_id));
CREATE TABLE IF NOT EXISTS polls(id TEXT PRIMARY KEY,post_id TEXT REFERENCES posts(id),message_id TEXT REFERENCES messages(id),question TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS options(id TEXT PRIMARY KEY,poll_id TEXT REFERENCES polls(id),label TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS votes(poll_id TEXT REFERENCES polls(id),user_id TEXT REFERENCES users(id),option_id TEXT REFERENCES options(id),PRIMARY KEY(poll_id,user_id));
CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY,owner TEXT REFERENCES users(id),category TEXT NOT NULL,expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS blocks(owner TEXT REFERENCES users(id),target TEXT REFERENCES users(id),PRIMARY KEY(owner,target));
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,reporter TEXT REFERENCES users(id),target_type TEXT NOT NULL,target_id TEXT NOT NULL,reason TEXT NOT NULL,created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id,created);
CREATE INDEX IF NOT EXISTS posts_created ON posts(created);
`);
migrate(db);
const uid = () => randomBytes(12).toString('base64url');
const stamp = () => new Date().toISOString();
const digest = s => createHash('sha256').update(s).digest('hex');
const hashPassword = p => { const salt = randomBytes(16).toString('hex'); return `${salt}:${scryptSync(p, salt, 64).toString('hex')}`; };
const passwordMatches = (p, h) => { const [salt, hash] = h.split(':'); return timingSafeEqual(scryptSync(p, salt, 64), Buffer.from(hash, 'hex')); };
const transaction = fn => { db.exec('BEGIN IMMEDIATE'); try { const result = fn(); db.exec('COMMIT'); return result; } catch (e) { db.exec('ROLLBACK'); throw e; } };
function fail(status, message) { throw Object.assign(new Error(message), { status }); }
function textInput(value, label, max = 4000, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && !value.trim())) fail(400, `${label} is required (up to ${max} characters).`);
  return value.trim();
}
const person = (u,viewer) => upgrade.person(u,viewer);
function addPoll(postId, messageId, poll) {
  if (!poll) return;
  const question = textInput(poll.question, 'Poll question', 160);
  if (!Array.isArray(poll.options) || poll.options.length < 2 || poll.options.length > 6) fail(400, 'Add 2–6 poll options.');
  const options = poll.options.map(v => textInput(v, 'Poll option', 80));
  if (new Set(options).size !== options.length) fail(400, 'Poll options must be different.');
  let closesAt=null;
  if(poll.closesAt!==undefined) {const deadline=Date.parse(poll.closesAt);if(!Number.isFinite(deadline)||deadline<=Date.now()||deadline>Date.now()+366*86400000)fail(400,'Choose a future poll deadline within one year.');closesAt=new Date(deadline).toISOString();}
  const id = uid(); db.prepare('INSERT INTO polls(id,post_id,message_id,question,closes_at) VALUES(?,?,?,?,?)').run(id, postId, messageId, question,closesAt);
  options.forEach(label => db.prepare('INSERT INTO options VALUES(?,?,?)').run(uid(), id, label));
}
function seed() {
  if (db.prepare('SELECT count(*) AS n FROM users').get().n) return;
  transaction(() => {
    const password = hashPassword('hello-hwc-2026');
    const users = [
      ['leib', 'Leib', 'leib@hwc.local', '1995-06-12', 'L', 'purple', 'A little hello goes a long way.'],
      ['mia', 'Mia Keller', 'mia@hwc.local', '1997-03-04', 'MK', 'peach', 'Always taking the scenic route.'],
      ['noah', 'Noah Fischer', 'noah@hwc.local', '1996-09-20', 'NF', 'green', 'Good food. Great company.'],
      ['emma', 'Emma Keller', 'emma@hwc.local', '1982-02-07', 'EK', 'yellow', 'The family’s unofficial photographer.'],
      ['leo', 'Leo', 'leo@hwc.local', '2012-04-19', 'LE', 'blue', 'Bikes, games & weekend adventures.'],
      ['sophie', 'Sophie Weber', 'sophie@hwc.local', '1998-05-14', 'SW', 'pink', 'Making ordinary days a little brighter.']
    ];
    users.forEach(([id, name, email, dob, avatar, color, bio]) => db.prepare('INSERT INTO users(id,name,email,password,dob,adult_verified,avatar,color,bio) VALUES(?,?,?,?,?,0,?,?,?)').run(id, name, email, password, dob, avatar, color, bio));
    const pairs = [['leib','mia','Friends'],['leib','noah','Friends'],['leib','emma','Family'],['leib','leo','Family'],['leib','sophie','Friends'],['emma','leo','Family'],['mia','noah','Friends']];
    pairs.forEach(([a,b,c]) => { db.prepare('INSERT INTO contacts VALUES(?,?,?)').run(a,b,c); db.prepare('INSERT INTO contacts VALUES(?,?,?)').run(b,a,c); });
    const groups = [['family','The family table','☀',['leib','emma','leo']],['weekend','Weekend people','✳',['leib','mia','noah','sophie']],['neighbors','Around the corner','⌂',['leib','noah','emma']]];
    groups.forEach(([id,name,emoji,members]) => { db.prepare('INSERT INTO groups(id,name,emoji,adult,owner_id) VALUES(?,?,?,0,?)').run(id,name,emoji,members[0]); members.forEach((m,index) => db.prepare('INSERT INTO members(group_id,user_id,role) VALUES(?,?,?)').run(id,m,index===0?'owner':'member')); db.prepare('INSERT INTO chats VALUES(?,?,?, ?,NULL,NULL,0,?)').run(`chat-${id}`,name,'group',id,stamp()); });
    db.prepare('INSERT INTO chats VALUES(?,?,?,NULL,NULL,NULL,0,?)').run('chat-mia','Mia Keller','private',stamp());
    ['leib','mia'].forEach(m => db.prepare('INSERT INTO chat_members VALUES(?,?)').run('chat-mia',m));
    const time = n => new Date(Date.now() - n * 60000).toISOString();
    const posts = [
      ['p-hike','mia','A little fresh air, a very long walk, and absolutely no regrets. Who’s coming next time? 🌿',{type:'connections'},'seed-landscape',26],
      ['p-poll','noah','Important weekend research. You know what to do. 🍝',{type:'category',category:'Friends'},null,75],
      ['p-family','emma','Sunday lunch at ours? Bring yourselves. I’ll take care of the rest. 💛',{type:'category',category:'Family'},null,125],
      ['p-small','sophie','Small win of the day: finally kept a plant alive for an entire month. Accepting applause. 🌱',{type:'connections'},null,240]
    ];
    db.prepare('INSERT INTO media VALUES(?,?,?,?,0)').run('seed-landscape','mia','image/svg+xml','@landscape');
    posts.forEach(([id,a,b,aud,m,n]) => {db.prepare('INSERT INTO posts(id,author,body,audience,adult,media_id,created) VALUES(?,?,?,?,0,?,?)').run(id,a,b,JSON.stringify(aud),m,time(n));if(m)db.prepare('INSERT INTO post_media(post_id,media_id,position) VALUES(?,?,0)').run(id,m);});
    addPoll('p-poll',null,{question:'What’s the plan for Saturday?',options:['Pizza & a movie 🍕','A little adventure 🥾','Game night 🎲']});
    db.prepare('INSERT INTO likes VALUES(?,?)').run('p-hike','emma'); db.prepare('INSERT INTO likes VALUES(?,?)').run('p-hike','noah');
    db.prepare('INSERT INTO comments VALUES(?,?,?,?,?)').run('c-seed','p-hike','noah','Count me in! I’ll bring the snacks.',time(15));
    const messages = [['m-family','chat-family','emma','Sunday lunch at 12? I’m making your favourite. 💛',110],['m-family2','chat-family','leo','I can bring dessert!',95],['m-weekend','chat-weekend','mia','That trail by the lake is calling our names. Saturday?',45],['m-weekend2','chat-weekend','noah','Yes! Easy route or the scenic one?',39],['m-mia','chat-mia','mia','Found a tiny café you would love. Coffee this week? ☕',12],['m-neighbor','chat-neighbors','noah','Anyone need anything from the market?',60]];
    messages.forEach(([id,c,a,b,n]) => db.prepare('INSERT INTO messages(id,chat_id,author,body,media_id,created) VALUES(?,?,?,?,NULL,?)').run(id,c,a,b,time(n)));
    db.prepare('INSERT INTO chats VALUES(?,?,?, ?,?,?,0,?)').run('thread-hike','Saturday by the lake','thread','weekend','message','m-weekend',time(40));
    db.prepare('INSERT INTO messages(id,chat_id,author,body,media_id,created) VALUES(?,?,?,?,NULL,?)').run('m-thread','thread-hike','mia','Let’s figure out the meeting point here. 9:30 at the station?',time(35));
  });
}
if (process.env.HWC_SEED !== '0') seed();

function mediaView(id) { const m = id && db.prepare('SELECT id,mime FROM media WHERE id=?').get(id); return m ? { id: m.id, mime: m.mime, url: `/media/${m.id}` } : null; }
function chatView(c, user) {
  return upgrade.chatView(c,user);
}
const blocked = (a,b) => Boolean(db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)').get(a,b,b,a));
const getPost = (id,user) => { const p = db.prepare('SELECT * FROM posts WHERE id=?').get(id); if (!postAllowed(db,user,p)) fail(404,'Post not found.'); return p; };
const getChat = (id,user) => { const c = db.prepare('SELECT * FROM chats WHERE id=?').get(id); if (!chatAllowed(db,user,c)) fail(404,'Conversation not found.'); return c; };
function validateAudience(a, user) {
  if (!a || !['connections','category','people','group','self'].includes(a.type)) fail(400,'Choose who can see this post.');
  if (a.type === 'category') { const category = textInput(a.category,'Circle',30); if (!db.prepare('SELECT 1 FROM contacts WHERE owner=? AND category=?').get(user.id,category)) fail(400,'This circle has no connections.'); return {type:a.type,category}; }
  if (a.type === 'people') {
    if (!Array.isArray(a.ids) || !a.ids.length || a.ids.length > 100) fail(400,'Select at least one person.');
    const ids = [...new Set(a.ids)]; ids.forEach(id => { if (!db.prepare('SELECT 1 FROM contacts WHERE owner=? AND target=?').get(user.id,id) || blocked(user.id,id)) fail(400,'Choose a connected person.'); });
    return {type:a.type,ids};
  }
  if (a.type === 'group') { const group=db.prepare('SELECT g.* FROM groups g JOIN members m ON m.group_id=g.id WHERE g.id=? AND m.user_id=?').get(a.groupId,user.id);if(!group || (group.adult&&!adultAllowed(user))) fail(400,'Choose one of your available groups.'); return {type:a.type,groupId:a.groupId}; }
  return {type:a.type};
}
function validMedia(id,user,adult) {
  if (!id) return null;
  if(typeof id!=='string')fail(400,'Choose a valid attachment.');
  const m = db.prepare('SELECT * FROM media WHERE id=?').get(id);
  if (!m || m.owner !== user.id || m.adult !== Number(adult)) fail(400,'Attachment owner and content rating must match.');
  return id;
}
function mediaAllowed(id, user) {
  const m = db.prepare('SELECT * FROM media WHERE id=?').get(id);
  if (!m || (m.adult && !adultAllowed(user))) return null;
  if (m.owner === user.id) return m;
  if (db.prepare('SELECT p.* FROM posts p LEFT JOIN post_media pm ON pm.post_id=p.id WHERE p.media_id=? OR pm.media_id=?').all(id,id).some(p => postAllowed(db,user,p))) return m;
  if (db.prepare('SELECT * FROM messages WHERE media_id=? AND deleted_at IS NULL').all(id).some(message => messageAllowed(db,user,message))) return m;
  if (db.prepare('SELECT * FROM groups WHERE avatar_media_id=?').all(id).some(g=>(!g.adult||adultAllowed(user))&&db.prepare('SELECT 1 FROM members WHERE group_id=? AND user_id=?').get(g.id,user.id)))return m;
  if (db.prepare("SELECT * FROM users WHERE photo_media_id=? AND profile_visibility='connections'").all(id).some(u=>!blocked(user.id,u.id)&&db.prepare('SELECT 1 FROM contacts WHERE owner=? AND target=?').get(u.id,user.id)))return m;
  return null;
}
const events = new Set();
function changed(scope={}) {
  for (const event of events) {
    const current=sessionUser(event.req);if(!current){event.res.end();continue;}
    let allowed=scope.users?.includes(current.id);
    if(scope.chatId)allowed=chatAllowed(db,current,db.prepare('SELECT * FROM chats WHERE id=?').get(scope.chatId));
    if(scope.postId)allowed=postAllowed(db,current,db.prepare('SELECT * FROM posts WHERE id=?').get(scope.postId));
    if(scope.actorId&&blocked(current.id,scope.actorId))allowed=false;
    if(allowed)event.res.write('event: change\ndata: {}\n\n');
  }
}
const upgrade=createUpgrade({db,uid,stamp,fail,textInput,body,json:(...args)=>json(...args),transaction,blocked,changed,validMedia,mediaView});
function sessionUser(req) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)hwc=([^;]+)/)?.[1];
  if (!token) return null;
  const user=db.prepare('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?').get(digest(token),Date.now());
  return user && ageAt(user.dob)>=MINIMUM_AGE ? user : null;
}
function startSession(res,user) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),user.id,Date.now()+7*86400000);
  res.setHeader('Set-Cookie',`hwc=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${process.env.APP_ORIGIN?.startsWith('https:') ? '; Secure' : ''}`);
}
const rates = new Map();
function rate(req,key,max=40) {
  const id = `${req.socket.remoteAddress}:${key}`, now = Date.now();
  if (rates.size > 5000) for (const [k,v] of rates) if (v.until < now) rates.delete(k);
  let r = rates.get(id); if (!r || now > r.until) { r = {n:0,until:now+60000}; rates.set(id,r); }
  if (++r.n > max) fail(429,'A little too fast. Try again in a minute.');
}
async function body(req, max=65536, binary=false) {
  const chunks = []; let length = 0;
  for await (const chunk of req) { length += chunk.length; if (length > max) fail(413,binary?'File is too large. The limit is 25 MB.':'Request is too large.'); chunks.push(chunk); }
  const buffer = Buffer.concat(chunks);
  if (binary) return buffer;
  try { const parsed=JSON.parse(buffer.toString('utf8') || '{}');if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))fail(400,'Send a JSON object.');return parsed; } catch (error) { if(error.status)throw error;fail(400,'Invalid request.'); }
}
const json = (res,status,data) => { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); };
async function api(req,res,url,user) {
  const path = url.pathname, method = req.method;
  if (method === 'GET' && path === '/api/session') return json(res,200,{user:user ? upgrade.session(user) : null,demoEnabled:process.env.HWC_DEMO !== '0',minimumAge:MINIMUM_AGE});
  if (method === 'POST' && ['/api/login','/api/signup','/api/demo'].includes(path)) {
    rate(req,'auth',15); const b = await body(req); let account;
    if (path === '/api/demo') { if (process.env.HWC_DEMO === '0') fail(404,'Demo disabled.'); account = db.prepare("SELECT * FROM users WHERE id='leib'").get(); if (!account) fail(404,'Demo not available.'); }
    else {
      const email = textInput(b.email,'Email',254).toLowerCase(), password = textInput(b.password,'Password',128);
      if (path === '/api/signup') {
        const name = textInput(b.name,'Name',60), age = ageAt(b.dob);
        if (age < MINIMUM_AGE || age > 120) fail(400,`HWC currently supports ages ${MINIMUM_AGE} and above.`);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,'Enter a valid email address.');
        if (password.length < 12) fail(400,'Use a password with at least 12 characters.');
        if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) fail(409,'An account already uses this email.');
        const id = uid(); db.prepare('INSERT INTO users(id,name,email,password,dob,adult_verified,avatar,color,bio) VALUES(?,?,?,?,?,0,?,?,?)').run(id,name,email,hashPassword(password),b.dob,name.split(/\s+/).map(v=>v[0]).slice(0,2).join('').toUpperCase(),'purple','');
        account = db.prepare('SELECT * FROM users WHERE id=?').get(id);
      } else {
        account = db.prepare('SELECT * FROM users WHERE email=?').get(email);
        const dummy = '00000000000000000000000000000000:'+'0'.repeat(128);
        if (!passwordMatches(password,account?.password || dummy) || !account) fail(401,'Email or password does not match.');
      }
    }
    if(ageAt(account.dob)<MINIMUM_AGE)fail(403,`This deployment requires age ${MINIMUM_AGE} or older.`);
    startSession(res,account); return json(res,200,{ok:true});
  }
  if (!user) fail(401,'Please sign in.');
  if (method === 'POST') rate(req,`write:${user.id}`,120);
  if(await upgrade.handle(req,res,url,user))return;
  if (method === 'POST' && path === '/api/logout') { const token = req.headers.cookie?.match(/(?:^|;\s*)hwc=([^;]+)/)?.[1]; if(token) db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token)); res.setHeader('Set-Cookie','hwc=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return json(res,200,{ok:true}); }
  if (method === 'GET' && path === '/api/events') {
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'}); res.write(': connected\n\n');const event={res,req};events.add(event);
    const heartbeat = setInterval(() => { if (!sessionUser(req)) {res.end();return;} res.write(': heartbeat\n\n'); },25000);
    req.on('close',()=>{clearInterval(heartbeat);events.delete(event);}); return;
  }
  if (method === 'GET' && path === '/api/bootstrap') {
    const contacts = db.prepare('SELECT u.*,c.category FROM users u JOIN contacts c ON c.target=u.id WHERE c.owner=? ORDER BY u.name').all(user.id).filter(u=>!blocked(user.id,u.id)).map(u=>({...person(u,user),category:u.category}));
    const groups = db.prepare('SELECT g.* FROM groups g JOIN members m ON m.group_id=g.id WHERE m.user_id=?').all(user.id).filter(g=>!g.adult || adultAllowed(user)).map(g=>upgrade.groupView(g,user));
    const chats = db.prepare('SELECT * FROM chats').all().filter(c=>chatAllowed(db,user,c)).map(c=>chatView(c,user)).sort((a,b)=>(b.latest?.created||b.created).localeCompare(a.latest?.created||a.created));
    const {posts,nextCursor}=upgrade.feed(user,url),notificationData=upgrade.notifications(user);
    return json(res,200,{user:upgrade.session(user),contacts,groups,chats,posts,feedNextCursor:nextCursor,preferences:upgrade.preferences(user),notifications:notificationData.notifications,unreadNotifications:notificationData.unreadCount,blocked:db.prepare('SELECT target FROM blocks WHERE owner=?').all(user.id).map(b=>({...person(db.prepare('SELECT * FROM users WHERE id=?').get(b.target),user)}))});
  }
  if (method === 'POST' && path === '/api/posts') {
    const b=await body(req), adult=Boolean(b.adult); if (adult && !adultAllowed(user)) fail(403,'Adult content requires verified adult status. It is disabled for unverified accounts.');
    const audience=validateAudience(b.audience,user), content=textInput(b.body||'','Post',4000,true), mediaIds=upgrade.mediaIds(b.mediaIds ?? (b.mediaId?[b.mediaId]:[]),user,adult);
    if(!content && !mediaIds.length && !b.poll) fail(400,'Write something or add a photo, video, or poll.');
    const id=uid(); transaction(()=>{ db.prepare('INSERT INTO posts(id,author,body,audience,adult,media_id,created) VALUES(?,?,?,?,?,?,?)').run(id,user.id,content,JSON.stringify(audience),Number(adult),mediaIds[0]||null,stamp());upgrade.attachPost(id,mediaIds); addPoll(id,null,b.poll); }); changed({postId:id}); return json(res,201,{id});
  }
  let m;
  if (method==='POST' && (m=path.match(/^\/api\/posts\/([^/]+)\/(like|comments)$/))) {
    const p=getPost(m[1],user), b=await body(req);
    if (m[2]==='like') { if(db.prepare('SELECT 1 FROM likes WHERE post_id=? AND user_id=?').get(p.id,user.id)) db.prepare('DELETE FROM likes WHERE post_id=? AND user_id=?').run(p.id,user.id); else {db.prepare('INSERT INTO likes VALUES(?,?)').run(p.id,user.id);upgrade.notify(p.author,user.id,'reactions','post',p.id);} }
    else {db.prepare('INSERT INTO comments VALUES(?,?,?,?,?)').run(uid(),p.id,user.id,textInput(b.body,'Comment',1000),stamp());upgrade.notify(p.author,user.id,'comments','post',p.id);}
    changed({postId:p.id}); return json(res,200,{ok:true});
  }
  if (method==='POST' && path==='/api/threads') {
    const b=await body(req); let source,group=null,adult;
    if (b.sourceType==='post') { source=getPost(b.sourceId,user); adult=source.adult; }
    else if (b.sourceType==='message') {
      source=upgrade.getMessage(b.sourceId,user);if(source.deleted_at)fail(404,'Message not found.');const c=getChat(source.chat_id,user);
      // Threads cannot silently widen a private conversation or nest into a different audience.
      if(c.kind!=='group') fail(400,'Start a message conversation inside a group chat.'); group=c.group_id; adult=c.adult;
    } else fail(400,'Choose a message or post.');
    const existing=db.prepare('SELECT id FROM chats WHERE source_type=? AND source_id=?').get(b.sourceType,source.id);
    if(existing) return json(res,200,{id:existing.id});
    const id=uid(),title=textInput(b.title||source.body.slice(0,70)||'A new conversation','Conversation title',100);
    db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?,?,?)').run(id,title,'thread',group,b.sourceType,source.id,adult,stamp()); changed({chatId:id}); return json(res,201,{id});
  }
  if (method==='POST' && (m=path.match(/^\/api\/chats\/([^/]+)\/messages$/))) {
    const c=getChat(m[1],user), b=await body(req), content=textInput(b.body||'','Message',4000,true),media=validMedia(b.mediaId,user,c.adult);
    let replyTo=null;if(b.replyTo!==undefined){const reply=upgrade.getMessage(b.replyTo,user);if(reply.chat_id!==c.id)fail(400,'Reply to a message in this conversation.');replyTo=reply.id;}
    if(!content && !media && !b.poll) fail(400,'Write a message or add an attachment.');
    const id=uid(); transaction(()=>{db.prepare('INSERT INTO messages(id,chat_id,author,body,media_id,created,reply_to) VALUES(?,?,?,?,?,?,?)').run(id,c.id,user.id,content,media,stamp(),replyTo);addPoll(null,id,b.poll);upgrade.notifyMessage(id);});changed({chatId:c.id,actorId:user.id});return json(res,201,{id});
  }
  if(method==='POST' && path==='/api/chats') {
    const b=await body(req); if(!['private','group'].includes(b.kind))fail(400,'Choose private or group chat.');
    if(!Array.isArray(b.members)||!b.members.length||b.members.length>100)fail(400,'Choose 1–100 connections.');
    const members=[...new Set(b.members)]; members.forEach(id=>{if(!db.prepare('SELECT 1 FROM contacts WHERE owner=? AND target=?').get(user.id,id)||blocked(user.id,id))fail(400,'Choose a connected person.');});
    if(b.kind==='group'&&members.length>99)fail(400,'Groups support up to 100 members including you.');
    if(b.kind==='private'&&members.length!==1)fail(400,'A private chat needs one other person.');
    if(b.kind==='private') { const existing=db.prepare("SELECT c.* FROM chats c JOIN chat_members a ON a.chat_id=c.id JOIN chat_members b ON b.chat_id=c.id WHERE c.kind='private' AND a.user_id=? AND b.user_id=?").get(user.id,members[0]);if(existing)return json(res,200,{id:existing.id}); }
    const adult=Boolean(b.adult); if(adult && [user.id,...members].some(id=>!adultAllowed(db.prepare('SELECT * FROM users WHERE id=?').get(id))))fail(403,'Adult groups require verified adults only.');
    const id=uid(),title=b.kind==='private'?'Private chat':textInput(b.title,'Group name',80);
    transaction(()=>{if(b.kind==='group'){db.prepare('INSERT INTO groups(id,name,emoji,adult,owner_id,description) VALUES(?,?,?,?,?,?)').run(id,title,'✳',Number(adult),user.id,textInput(b.description||'','Description',500,true));[user.id,...members].forEach((m,index)=>db.prepare('INSERT INTO members(group_id,user_id,role) VALUES(?,?,?)').run(id,m,index===0?'owner':'member'));}db.prepare('INSERT INTO chats VALUES(?,?,?,?,NULL,NULL,?,?)').run(id,title,b.kind,b.kind==='group'?id:null,Number(adult),stamp());if(b.kind==='private')[user.id,...members].forEach(m=>db.prepare('INSERT INTO chat_members VALUES(?,?)').run(id,m));});changed({chatId:id});return json(res,201,{id});
  }
  if(method==='POST' && (m=path.match(/^\/api\/polls\/([^/]+)\/vote$/))) {
    const poll=db.prepare('SELECT * FROM polls WHERE id=?').get(m[1]);if(!poll)fail(404,'Poll not found.');
    if(poll.post_id)getPost(poll.post_id,user);else {const msg=upgrade.getMessage(poll.message_id,user);if(msg.deleted_at)fail(404,'Poll not found.');}
    if(poll.closes_at&&Date.parse(poll.closes_at)<=Date.now())fail(409,'This poll has closed.');
    const b=await body(req);if(!db.prepare('SELECT 1 FROM options WHERE id=? AND poll_id=?').get(b.optionId,poll.id))fail(400,'Choose a poll option.');
    db.prepare('INSERT INTO votes VALUES(?,?,?) ON CONFLICT(poll_id,user_id) DO UPDATE SET option_id=excluded.option_id').run(poll.id,user.id,b.optionId);changed(poll.post_id?{postId:poll.post_id}:{chatId:upgrade.getMessage(poll.message_id,user).chat_id});return json(res,200,{ok:true});
  }
  if(method==='POST' && path==='/api/media') {
    rate(req,'uploads',15); const adult=url.searchParams.get('adult')==='1';if(adult&&!adultAllowed(user))fail(403,'Adult uploads require verified adult status.');
    const buffer=await body(req,25*1024*1024,true),mime=(req.headers['content-type']||'').split(';')[0];
    const signatures={'image/jpeg':()=>buffer[0]===255&&buffer[1]===216&&buffer[2]===255,'image/png':()=>buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'image/webp':()=>buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP','video/mp4':()=>buffer.toString('ascii',4,8)==='ftyp','video/webm':()=>buffer.subarray(0,4).equals(Buffer.from([26,69,223,163]))};
    if(buffer.length<12||!signatures[mime]?.())fail(400,'Choose a valid JPEG, PNG, WebP, MP4, or WebM file.');
    const id=uid();writeFileSync(join(DATA,'uploads',id),buffer);db.prepare('INSERT INTO media VALUES(?,?,?,?,?)').run(id,user.id,mime,id,Number(adult));return json(res,201,mediaView(id));
  }
  if(method==='POST' && path==='/api/invites') {
    const b=await body(req),category=textInput(b.category,'Circle',30),token=uid(),hours=b.expiresHours ?? 24;
    if(!Number.isInteger(hours)||hours<1||hours>168)fail(400,'Invitation expiry must be 1–168 hours.');
    const origin=process.env.APP_ORIGIN||`http://localhost:${PORT}`,link=`${origin}/?invite=${token}`;
    const svg=qrSvg(link),expires=Date.now()+hours*3600000;db.prepare('INSERT INTO invites(token,owner,category,expires,used) VALUES(?,?,?,?,0)').run(digest(token),user.id,category,expires);
    return json(res,201,{id:digest(token),url:link,svg,category,expires:new Date(expires).toISOString()});
  }
  if(method==='GET' && (m=path.match(/^\/api\/invites\/([^/]+)$/))) {
    const invite=db.prepare('SELECT * FROM invites WHERE token=? AND used=0 AND revoked_at IS NULL AND expires>?').get(digest(m[1]),Date.now());if(!invite)fail(404,'This invitation has expired, was revoked, or was already used.');
    return json(res,200,{owner:person(db.prepare('SELECT * FROM users WHERE id=?').get(invite.owner)),category:invite.category,own:invite.owner===user.id});
  }
  if(method==='POST' && (m=path.match(/^\/api\/invites\/([^/]+)\/accept$/))) {
    const b=await body(req),category=textInput(b.category,'Your circle',30);
    let inviter;
    transaction(()=>{const invite=db.prepare('SELECT * FROM invites WHERE token=? AND used=0 AND revoked_at IS NULL AND expires>?').get(digest(m[1]),Date.now());if(!invite)fail(404,'This invitation has expired, was revoked, or was already used.');if(invite.owner===user.id)fail(400,'Send this invitation to someone else.');if(blocked(user.id,invite.owner))fail(403,'Unblock this person before connecting.');inviter=invite.owner;
    db.prepare('INSERT INTO contacts VALUES(?,?,?) ON CONFLICT(owner,target) DO UPDATE SET category=excluded.category').run(invite.owner,user.id,invite.category);db.prepare('INSERT INTO contacts VALUES(?,?,?) ON CONFLICT(owner,target) DO UPDATE SET category=excluded.category').run(user.id,invite.owner,category);db.prepare('UPDATE invites SET used=1 WHERE token=?').run(invite.token);upgrade.notify(invite.owner,user.id,'connections','connection',user.id);});changed({users:[user.id,inviter]});return json(res,200,{ok:true});
  }
  if(method==='POST' && (m=path.match(/^\/api\/contacts\/([^/]+)$/))) {
    const b=await body(req);if(!db.prepare('SELECT 1 FROM contacts WHERE owner=? AND target=?').get(user.id,m[1]))fail(404,'Connection not found.');db.prepare('UPDATE contacts SET category=? WHERE owner=? AND target=?').run(textInput(b.category,'Circle',30),user.id,m[1]);changed({users:[user.id,m[1]]});return json(res,200,{ok:true});
  }
  if(method==='POST' && path==='/api/blocks') {const b=await body(req);if(b.target===user.id||!db.prepare('SELECT 1 FROM users WHERE id=?').get(b.target))fail(400,'Choose another person.');if(b.unblock)db.prepare('DELETE FROM blocks WHERE owner=? AND target=?').run(user.id,b.target);else db.prepare('INSERT OR IGNORE INTO blocks VALUES(?,?)').run(user.id,b.target);changed({users:[user.id,b.target]});return json(res,200,{ok:true});}
  if(method==='POST' && path==='/api/reports') {
    const b=await body(req); if(b.targetType==='post')getPost(b.targetId,user);else if(b.targetType==='message')upgrade.getMessage(b.targetId,user);else fail(400,'Choose a post or message.');
    const id=uid();db.prepare('INSERT INTO reports VALUES(?,?,?,?,?,?)').run(id,user.id,b.targetType,b.targetId,textInput(b.reason,'Reason',1000),stamp());return json(res,201,{id,notice:'Report saved locally. This development app has no staffed moderation service.'});
  }
  fail(404,'Not found.');
}
const WEB_ROOT=existsSync(join(ROOT,'dist','index.html'))?join(ROOT,'dist'):join(ROOT,'public');
const mimeTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  try {
    const allowedHosts=new Set([`localhost:${PORT}`,`127.0.0.1:${PORT}`,...(process.env.APP_ORIGIN?[new URL(process.env.APP_ORIGIN).host]:[])]);
    if(!allowedHosts.has(req.headers.host))fail(403,'Host not allowed.');
    const origin=process.env.APP_ORIGIN||`http://${req.headers.host}`;
    const allowedOrigins=new Set([origin]);
    if(process.env.HWC_DEV_ORIGIN&&['127.0.0.1','localhost'].includes(HOST)){const development=new URL(process.env.HWC_DEV_ORIGIN);if(development.protocol==='http:'&&['127.0.0.1','localhost'].includes(development.hostname)){allowedOrigins.add(development.origin);development.hostname=development.hostname==='localhost'?'127.0.0.1':'localhost';allowedOrigins.add(development.origin);}}
    if(!['GET','HEAD'].includes(req.method)&&req.headers.origin&&!allowedOrigins.has(req.headers.origin))fail(403,'Cross-site request denied.');
    if(!['GET','HEAD'].includes(req.method)&&req.headers['sec-fetch-site']==='cross-site')fail(403,'Cross-site request denied.');
    const url=new URL(req.url,origin),user=sessionUser(req);
    if(url.pathname.startsWith('/api/'))return await api(req,res,url,user);
    if(url.pathname.startsWith('/media/')) {
      if(!user)fail(401,'Please sign in.');const m=mediaAllowed(url.pathname.slice(7),user);if(!m)fail(404,'Media not found.');
      const file=m.path==='@landscape'?join(ROOT,'public','assets','alpine.svg'):join(DATA,'uploads',m.path);
      const size=statSync(file).size,range=req.headers.range;
      res.setHeader('Content-Type',m.mime);res.setHeader('Cache-Control','private, no-store');res.setHeader('Accept-Ranges','bytes');
      if(range) { const r=range.match(/^bytes=(\d+)-(\d*)$/);if(!r)fail(416,'Invalid media range.');const start=Number(r[1]),end=r[2]?Math.min(Number(r[2]),size-1):size-1;if(start>end||start>=size)fail(416,'Invalid media range.');res.writeHead(206,{'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});return res.end(readFileSync(file).subarray(start,end+1)); }
      res.setHeader('Content-Length',size);return res.end(req.method==='HEAD'?undefined:readFileSync(file));
    }
    if(!['GET','HEAD'].includes(req.method))fail(405,'Method not allowed.');
    const pathname=decodeURIComponent(url.pathname),publicRoot=resolve(WEB_ROOT);let file=resolve(publicRoot,pathname==='/'?'index.html':`.${pathname}`);
    if(!file.startsWith(publicRoot+'\\')&&!file.startsWith(publicRoot+'/')&&file!==join(publicRoot,'index.html'))fail(404,'Not found.');
    if(!existsSync(file)&&!extname(pathname))file=join(publicRoot,'index.html');
    if(!existsSync(file)||!statSync(file).isFile())fail(404,'Not found.');res.setHeader('Content-Type',mimeTypes[extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-cache');res.end(req.method==='HEAD'?undefined:readFileSync(file));
  } catch(e) {if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Something went wrong. Please try again.'});else res.end();if(!e.status)console.error(e);}
});
server.listen(PORT,HOST,()=>console.log(`HWC is ready at http://localhost:${PORT}`));
const close=()=>{for(const event of events)event.res.end();server.close(()=>{db.close();process.exit(0);});};process.on('SIGINT',close);process.on('SIGTERM',close);
