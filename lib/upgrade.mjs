import { ageAt, adultAllowed, postAllowed, chatAllowed, messageAllowed } from './policy.mjs';

const notificationDefaults = Object.freeze({ messages:true, groupActivity:true, conversations:true, comments:true, reactions:true, connections:true });
const reactionChoices = new Set(['❤️','👍','😂','🎉','😮','🙏']);
const editWindow = 24 * 60 * 60 * 1000;

export function createUpgrade({ db, uid, stamp, fail, textInput, body, json, transaction, blocked, changed, validMedia, mediaView }) {
  const account = id => db.prepare('SELECT * FROM users WHERE id=?').get(id);
  const isVerified = user => Boolean(user?.adult_verified === 1 && ageAt(user.dob) >= 18);
  const preferences = user => {
    const row = db.prepare('SELECT * FROM preferences WHERE user_id=?').get(user.id);
    return { theme:row?.theme || 'system', adultOptIn:user.adult_opt_in === 1, notifications:{...notificationDefaults,...JSON.parse(row?.notifications || '{}')} };
  };
  function person(user, viewer) {
    const visible = viewer && (viewer.id === user.id || (user.profile_visibility !== 'private' && !blocked(viewer.id,user.id) && db.prepare('SELECT 1 FROM contacts WHERE owner=? AND target=?').get(user.id,viewer.id)));
    return { id:user.id, name:user.name, avatar:user.avatar, color:user.color, bio:visible ? user.bio : '', photo:visible ? mediaView(user.photo_media_id) : null, profileVisibility:user.profile_visibility || 'connections' };
  }
  const session = user => ({...person(user,user),email:user.email,age:ageAt(user.dob),adultVerified:isVerified(user),adultOptIn:user.adult_opt_in === 1,adultEnabled:adultAllowed(user)});
  function getMessage(id,user) {
    const message = db.prepare('SELECT * FROM messages WHERE id=?').get(id);
    if (!messageAllowed(db,user,message)) fail(404,'Message not found.');
    return message;
  }
  function getGroup(id,user) {
    const group = db.prepare('SELECT * FROM groups WHERE id=?').get(id);
    if (!group || (group.adult && !adultAllowed(user)) || !db.prepare('SELECT 1 FROM members WHERE group_id=? AND user_id=?').get(id,user.id)) fail(404,'Group not found.');
    return group;
  }
  const roleIn = (id,user) => db.prepare('SELECT role FROM members WHERE group_id=? AND user_id=?').get(id,user.id)?.role;
  const groupMuted = (id,user) => Boolean(id && db.prepare('SELECT muted FROM group_notification_settings WHERE group_id=? AND user_id=?').get(id,user.id)?.muted);
  function requireManager(group,user) {
    if (!['owner','admin'].includes(roleIn(group.id,user))) fail(403,'Only a group owner or admin can do that.');
  }
  function groupView(group,user) {
    const members = db.prepare('SELECT u.*,m.role FROM users u JOIN members m ON m.user_id=u.id WHERE m.group_id=? ORDER BY u.name').all(group.id);
    return { id:group.id,name:group.name,emoji:group.emoji,adult:group.adult,description:group.description,ownerId:group.owner_id,photo:mediaView(group.avatar_media_id),role:roleIn(group.id,user),members:members.map(u=>person(u,user)),memberRoles:members.map(u=>({userId:u.id,role:u.role})),notificationMuted:groupMuted(group.id,user) };
  }
  function pollView(poll,user) {
    if (!poll) return null;
    const vote = db.prepare('SELECT option_id FROM votes WHERE poll_id=? AND user_id=?').get(poll.id,user.id);
    return { id:poll.id,question:poll.question,voted:vote?.option_id || null,closesAt:poll.closes_at || null,closed:Boolean(poll.closes_at && Date.parse(poll.closes_at) <= Date.now()),options:db.prepare('SELECT o.id,o.label,(SELECT count(*) FROM votes v WHERE v.option_id=o.id) AS count FROM options o WHERE poll_id=?').all(poll.id) };
  }
  const canEdit = (item,user) => item.author === user.id && !item.deleted_at && Date.now()-Date.parse(item.created) <= editWindow;
  function messageView(message,user) {
    const deleted = Boolean(message.deleted_at);
    let replyTo = null;
    if (!deleted && message.reply_to) {
      const reply = db.prepare('SELECT * FROM messages WHERE id=? AND chat_id=?').get(message.reply_to,message.chat_id);
      if (messageAllowed(db,user,reply)) replyTo = {id:reply.id,body:reply.deleted_at ? '' : reply.body,author:person(account(reply.author),user),deleted:Boolean(reply.deleted_at)};
    }
    const reactions = deleted ? [] : db.prepare('SELECT emoji,count(*) AS count,max(CASE WHEN user_id=? THEN 1 ELSE 0 END) AS mine FROM message_reactions WHERE message_id=? AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.owner=? AND b.target=message_reactions.user_id) OR (b.target=? AND b.owner=message_reactions.user_id)) GROUP BY emoji ORDER BY emoji').all(user.id,message.id,user.id,user.id).map(r=>({...r,mine:Boolean(r.mine)}));
    const read = message.author === user.id && db.prepare('SELECT 1 FROM chat_reads WHERE chat_id=? AND user_id!=? AND read_at>=?').get(message.chat_id,user.id,message.created);
    return { id:message.id,chat_id:message.chat_id,body:deleted ? '' : message.body,created:message.created,media_id:deleted ? null : message.media_id,author:person(account(message.author),user),media:deleted ? null : mediaView(message.media_id),poll:deleted ? null : pollView(db.prepare('SELECT * FROM polls WHERE message_id=?').get(message.id),user),threadId:db.prepare("SELECT id FROM chats WHERE source_type='message' AND source_id=?").get(message.id)?.id || null,replyTo,reactions,editedAt:message.edited_at,deleted,canEdit:canEdit(message,user),canDelete:message.author===user.id&&!deleted,delivery:read ? 'read' : 'sent' };
  }
  function chatView(chat,user) {
    const group = chat.group_id && db.prepare('SELECT * FROM groups WHERE id=?').get(chat.group_id);
    const members = group ? db.prepare('SELECT u.*,m.role FROM users u JOIN members m ON m.user_id=u.id WHERE m.group_id=?').all(group.id) : db.prepare('SELECT u.* FROM users u JOIN chat_members m ON m.user_id=u.id WHERE m.chat_id=?').all(chat.id);
    const other = chat.kind === 'private' && members.find(u=>u.id!==user.id);
    const readAt = db.prepare('SELECT read_at FROM chat_reads WHERE chat_id=? AND user_id=?').get(chat.id,user.id)?.read_at || null;
    const visibleAuthor='NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.owner=? AND b.target=messages.author) OR (b.target=? AND b.owner=messages.author))';
    const latest=db.prepare(`SELECT * FROM messages WHERE chat_id=? AND ${visibleAuthor} ORDER BY created DESC,id DESC LIMIT 1`).get(chat.id,user.id,user.id);
    const unreadCount=db.prepare(`SELECT count(*) AS n FROM messages WHERE chat_id=? AND ${visibleAuthor} AND author!=? AND deleted_at IS NULL AND created>?`).get(chat.id,user.id,user.id,user.id,readAt || '').n;
    return {...chat,title:other?.name || (chat.kind==='group' ? group?.name : chat.title),avatar:other?.avatar || group?.emoji || '↳',color:other?.color || 'purple',memberCount:members.length,members:members.map(u=>person(u,user)),photo:other ? person(other,user).photo : mediaView(group?.avatar_media_id),description:group?.description || '',ownerId:group?.owner_id || null,role:group ? roleIn(group.id,user) : null,memberRoles:group ? members.map(m=>({userId:m.id,role:m.role})) : [],notificationMuted:groupMuted(group?.id,user),unreadCount,readAt,latest:latest ? {body:latest.deleted_at ? 'Message deleted' : latest.body || 'Shared an attachment',created:latest.created,own:latest.author===user.id} : null};
  }
  function postView(post,user) {
    const ids = db.prepare('SELECT media_id FROM post_media WHERE post_id=? ORDER BY position').all(post.id).map(m=>m.media_id);
    if (!ids.length && post.media_id) ids.push(post.media_id);
    const mediaItems = ids.map(mediaView).filter(Boolean);
    return {id:post.id,body:post.body,audience:JSON.parse(post.audience),adult:post.adult,media_id:post.media_id,created:post.created,author:person(account(post.author),user),media:mediaItems[0] || null,mediaItems,editedAt:post.edited_at,canEdit:canEdit(post,user),canDelete:post.author===user.id,likes:db.prepare('SELECT count(*) AS n FROM likes WHERE post_id=?').get(post.id).n,liked:Boolean(db.prepare('SELECT 1 FROM likes WHERE post_id=? AND user_id=?').get(post.id,user.id)),comments:db.prepare('SELECT * FROM comments WHERE post_id=? ORDER BY created,id').all(post.id).filter(c=>!blocked(user.id,c.author)).map(c=>({...c,author:person(account(c.author),user)})),poll:pollView(db.prepare('SELECT * FROM polls WHERE post_id=?').get(post.id),user),threadId:db.prepare("SELECT id FROM chats WHERE source_type='post' AND source_id=?").get(post.id)?.id || null};
  }
  function pageArguments(url,defaultLimit) {
    const input = url.searchParams.get('limit');
    const limit = input === null ? defaultLimit : Number(input);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail(400,'Page limit must be 1–100.');
    let before = null;
    if (url.searchParams.has('before')) {
      try { before=JSON.parse(Buffer.from(url.searchParams.get('before'),'base64url').toString()); } catch { fail(400,'Invalid page cursor.'); }
      if (!before || typeof before.created!=='string' || typeof before.id!=='string') fail(400,'Invalid page cursor.');
    }
    return {limit,before};
  }
  function queryPage(table,where,parameters,url,defaultLimit,allowed) {
    // table/where are internal constants; client cursor values stay bound parameters.
    const {limit,before}=pageArguments(url,defaultLimit),visible=[];let pointer=before;
    while(visible.length<=limit) {
      const clause=pointer ? ' AND (created<? OR (created=? AND id<?))' : '';
      const cursorParameters=pointer ? [pointer.created,pointer.created,pointer.id] : [];
      const batch=db.prepare(`SELECT * FROM ${table} WHERE ${where}${clause} ORDER BY created DESC,id DESC LIMIT 100`).all(...parameters,...cursorParameters);
      for(const row of batch) {if(allowed(row))visible.push(row);if(visible.length>limit)break;}
      if(batch.length<100||visible.length>limit)break;
      pointer=batch.at(-1);
    }
    const items=visible.slice(0,limit),last=items.at(-1);
    return {items,nextCursor:visible.length>limit ? Buffer.from(JSON.stringify({created:last.created,id:last.id})).toString('base64url') : null};
  }
  function feed(user,url) {
    const page=queryPage('posts','deleted_at IS NULL',[],url,30,p=>postAllowed(db,user,p));
    return {posts:page.items.map(p=>postView(p,user)),nextCursor:page.nextCursor};
  }
  function mediaIds(input,user,adult) {
    if (input === undefined) return [];
    if (!Array.isArray(input) || input.length>8 || input.some(id=>typeof id!=='string'||!id)) fail(400,'Choose up to 8 photos or videos.');
    return [...new Set(input)].map(id=>validMedia(id,user,adult));
  }
  function attachPost(postId,ids) {
    db.prepare('DELETE FROM post_media WHERE post_id=?').run(postId);
    ids.forEach((id,index)=>db.prepare('INSERT INTO post_media(post_id,media_id,position) VALUES(?,?,?)').run(postId,id,index));
  }
  function notify(recipient,actor,type,targetType,targetId) {
    if (recipient===actor || blocked(recipient,actor)) return;
    const user=account(recipient); if (!user || !preferences(user).notifications[type]) return;
    if(targetType==='message') {
      const chat=db.prepare('SELECT c.id,c.group_id FROM chats c JOIN messages m ON m.chat_id=c.id WHERE m.id=?').get(targetId);if(groupMuted(chat?.group_id,user))return;
      if(type!=='reactions') {
        const existing=db.prepare("SELECT n.id FROM notifications n JOIN messages m ON m.id=n.target_id WHERE n.recipient=? AND n.actor=? AND n.type=? AND n.target_type='message' AND n.read_at IS NULL AND m.chat_id=? LIMIT 1").get(recipient,actor,type,chat.id);
        if(existing) {db.prepare('UPDATE notifications SET target_id=?,created=? WHERE id=?').run(targetId,stamp(),existing.id);return;}
      }
    }
    const duplicate=db.prepare('SELECT id FROM notifications WHERE recipient=? AND actor=? AND type=? AND target_type=? AND target_id=? AND read_at IS NULL LIMIT 1').get(recipient,actor,type,targetType,targetId);
    if(duplicate) {db.prepare('UPDATE notifications SET created=? WHERE id=?').run(stamp(),duplicate.id);return;}
    db.prepare('INSERT INTO notifications(id,recipient,actor,type,target_type,target_id,created) VALUES(?,?,?,?,?,?,?)').run(uid(),recipient,actor,type,targetType,targetId,stamp());
  }
  function notifyMessage(id) {
    const message=db.prepare('SELECT * FROM messages WHERE id=?').get(id),chat=db.prepare('SELECT * FROM chats WHERE id=?').get(message.chat_id);
    const type=chat.kind==='thread' ? 'conversations' : chat.kind==='group' ? 'groupActivity' : 'messages';
    for(const recipient of db.prepare('SELECT * FROM users').all()) if(messageAllowed(db,recipient,message)) notify(recipient.id,message.author,type,'message',id);
  }
  function notifications(user) {
    const records=db.prepare('SELECT * FROM notifications WHERE recipient=? ORDER BY created DESC,id DESC LIMIT 500').all(user.id),items=[];
    for(const record of records) {
      if(blocked(user.id,record.actor)) continue;
      let chatId=null,postId=null,content='',title='';
      if(record.target_type==='message') {
        const message=db.prepare('SELECT * FROM messages WHERE id=?').get(record.target_id);
        if(!messageAllowed(db,user,message)||message.deleted_at)continue;
        chatId=message.chat_id;content=message.body || 'Shared an attachment';
        title=record.type==='reactions' ? 'Reacted to your message' : record.type==='conversations' ? 'Replied in a conversation' : 'Sent a message';
      } else if(record.target_type==='post') {
        const post=db.prepare('SELECT * FROM posts WHERE id=?').get(record.target_id);if(!postAllowed(db,user,post))continue;
        postId=post.id;content=post.body || 'Shared a post';title=record.type==='comments' ? 'Commented on your post' : 'Liked your post';
      } else if(record.target_type==='connection') {
        if(!db.prepare('SELECT 1 FROM contacts WHERE owner=? AND target=?').get(user.id,record.actor))continue;
        title='Accepted your connection invitation';content='You can now share with each other.';
      } else continue;
      items.push({id:record.id,type:record.type,actor:person(account(record.actor),user),title,body:content.slice(0,180),created:record.created,readAt:record.read_at,chatId,postId});
      if(items.length===100)break;
    }
    return {notifications:items,unreadCount:items.filter(n=>!n.readAt).length};
  }
  function imageMedia(id,user,adult=false) {
    if(id===null)return null;
    validMedia(id,user,adult);
    const media=db.prepare('SELECT * FROM media WHERE id=?').get(id);
    if(!media || !media.mime.startsWith('image/'))fail(400,'Choose an image for the profile or group photo.');
    return id;
  }
  async function handle(req,res,url,user) {
    const path=url.pathname,method=req.method;let match;
    if(method==='GET'&&path==='/api/feed'){json(res,200,feed(user,url));return true;}
    if(method==='GET'&&path==='/api/preferences'){json(res,200,preferences(user));return true;}
    if(method==='POST'&&path==='/api/preferences') {
      const input=await body(req),previous=preferences(user),theme=input.theme ?? previous.theme;
      if(!['system','light','dark'].includes(theme))fail(400,'Choose light, dark, or system theme.');
      if(input.adultOptIn!==undefined&&typeof input.adultOptIn!=='boolean')fail(400,'Adult opt-in must be a boolean.');
      if(input.adultOptIn&&!isVerified(user))fail(403,'Adult content requires trusted age verification and age 18 or older.');
      if(input.notifications!==undefined && (!input.notifications || typeof input.notifications!=='object' || Array.isArray(input.notifications)))fail(400,'Invalid notification preferences.');
      const settings={...previous.notifications};
      for(const [key,value] of Object.entries(input.notifications || {})) {if(!Object.hasOwn(notificationDefaults,key)||typeof value!=='boolean')fail(400,'Invalid notification preference.');settings[key]=value;}
      transaction(()=>{db.prepare('INSERT INTO preferences(user_id,theme,notifications) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET theme=excluded.theme,notifications=excluded.notifications').run(user.id,theme,JSON.stringify(settings));if(input.adultOptIn!==undefined)db.prepare('UPDATE users SET adult_opt_in=? WHERE id=?').run(Number(input.adultOptIn),user.id);});
      changed({users:[user.id]});json(res,200,{ok:true});return true;
    }
    if(method==='POST'&&path==='/api/profile') {
      const input=await body(req),visibility=input.profileVisibility ?? user.profile_visibility;
      if(!['connections','private'].includes(visibility))fail(400,'Choose connections or private profile visibility.');
      const photo=input.photoMediaId===undefined ? user.photo_media_id : imageMedia(input.photoMediaId,user);
      db.prepare('UPDATE users SET name=?,bio=?,photo_media_id=?,profile_visibility=? WHERE id=?').run(textInput(input.name,'Name',60),textInput(input.bio||'','Bio',160,true),photo,visibility,user.id);
      changed({users:[user.id,...db.prepare('SELECT target FROM contacts WHERE owner=?').all(user.id).map(c=>c.target)]});json(res,200,{ok:true});return true;
    }
    if(method==='GET'&&(match=path.match(/^\/api\/posts\/([^/]+)$/))) {
      const post=db.prepare('SELECT * FROM posts WHERE id=?').get(match[1]);if(!postAllowed(db,user,post))fail(404,'Post not found.');json(res,200,{post:postView(post,user)});return true;
    }
    if(method==='POST'&&(match=path.match(/^\/api\/posts\/([^/]+)\/(edit|delete)$/))) {
      const post=db.prepare('SELECT * FROM posts WHERE id=?').get(match[1]);if(!postAllowed(db,user,post))fail(404,'Post not found.');
      if(post.author!==user.id)fail(403,'Only the author can change this post.');
      const input=await body(req);
      const affected=db.prepare('SELECT * FROM users').all().filter(u=>postAllowed(db,u,post)).map(u=>u.id);
      if(match[2]==='delete')db.prepare('UPDATE posts SET deleted_at=? WHERE id=?').run(stamp(),post.id);
      else {
        if(!canEdit(post,user))fail(403,'Posts can be edited for 24 hours.');
        const content=textInput(input.body||'','Post',4000,true);
        const ids=input.mediaIds===undefined ? db.prepare('SELECT media_id FROM post_media WHERE post_id=? ORDER BY position').all(post.id).map(m=>m.media_id) : mediaIds(input.mediaIds,user,post.adult);
        if(!content&&!ids.length&&!db.prepare('SELECT 1 FROM polls WHERE post_id=?').get(post.id))fail(400,'Write something or keep an attachment.');
        transaction(()=>{db.prepare('UPDATE posts SET body=?,media_id=?,edited_at=? WHERE id=?').run(content,ids[0]||null,stamp(),post.id);attachPost(post.id,ids);});
      }
      changed({users:affected});json(res,200,{ok:true});return true;
    }
    if(method==='GET'&&(match=path.match(/^\/api\/chats\/([^/]+)$/))) {
      const chat=db.prepare('SELECT * FROM chats WHERE id=?').get(match[1]);if(!chatAllowed(db,user,chat))fail(404,'Conversation not found.');
      const query=textInput(url.searchParams.get('q') || '','Search',200,true).toLocaleLowerCase();
      const page=queryPage('messages','chat_id=?',[chat.id],url,50,m=>messageAllowed(db,user,m)&&(!query || (!m.deleted_at&&m.body.toLocaleLowerCase().includes(query))));let source=null;
      if(chat.source_type==='post') {const post=db.prepare('SELECT * FROM posts WHERE id=?').get(chat.source_id);source={body:post.body,author:person(account(post.author),user),kind:'post',deleted:false};}
      if(chat.source_type==='message') {const message=getMessage(chat.source_id,user);source={body:message.deleted_at ? '' : message.body,author:person(account(message.author),user),kind:'message',deleted:Boolean(message.deleted_at)};}
      const typing=db.prepare('SELECT u.* FROM users u JOIN chat_typing t ON t.user_id=u.id WHERE t.chat_id=? AND t.expires>? AND t.user_id!=?').all(chat.id,Date.now(),user.id).filter(u=>!blocked(user.id,u.id)&&chatAllowed(db,u,chat)).map(u=>person(u,user));
      json(res,200,{chat:chatView(chat,user),messages:page.items.reverse().map(m=>messageView(m,user)),source,typing,nextCursor:page.nextCursor});return true;
    }
    if(method==='GET'&&(match=path.match(/^\/api\/messages\/([^/]+)$/))) {json(res,200,{message:messageView(getMessage(match[1],user),user)});return true;}
    if(method==='POST'&&(match=path.match(/^\/api\/messages\/([^/]+)\/(edit|delete|reaction)$/))) {
      const message=getMessage(match[1],user),input=await body(req);if(message.deleted_at)fail(404,'Message not found.');
      if(match[2]==='reaction') {
        if(!reactionChoices.has(input.emoji))fail(400,'Choose one of the supported reactions.');
        const existing=db.prepare('SELECT 1 FROM message_reactions WHERE message_id=? AND user_id=? AND emoji=?').get(message.id,user.id,input.emoji);
        if(existing)db.prepare('DELETE FROM message_reactions WHERE message_id=? AND user_id=? AND emoji=?').run(message.id,user.id,input.emoji);
        else {db.prepare('INSERT INTO message_reactions(message_id,user_id,emoji) VALUES(?,?,?)').run(message.id,user.id,input.emoji);notify(message.author,user.id,'reactions','message',message.id);}
      } else {
        if(message.author!==user.id)fail(403,'Only the author can change this message.');
        if(match[2]==='delete')transaction(()=>{db.prepare('UPDATE messages SET deleted_at=? WHERE id=?').run(stamp(),message.id);db.prepare("UPDATE chats SET title='Conversation from a deleted message' WHERE source_type='message' AND source_id=?").run(message.id);});
        else {if(!canEdit(message,user))fail(403,'Messages can be edited for 24 hours.');const content=textInput(input.body||'','Message',4000,true);if(!content&&!message.media_id&&!db.prepare('SELECT 1 FROM polls WHERE message_id=?').get(message.id))fail(400,'Keep a message or attachment.');db.prepare('UPDATE messages SET body=?,edited_at=? WHERE id=?').run(content,stamp(),message.id);}
      }
      changed({chatId:message.chat_id,actorId:user.id});json(res,200,{ok:true});return true;
    }
    if(method==='POST'&&(match=path.match(/^\/api\/chats\/([^/]+)\/(read|typing)$/))) {
      const chat=db.prepare('SELECT * FROM chats WHERE id=?').get(match[1]);if(!chatAllowed(db,user,chat))fail(404,'Conversation not found.');const input=await body(req);
      if(match[2]==='read') {
        const now=stamp();transaction(()=>{db.prepare('INSERT INTO chat_reads(chat_id,user_id,read_at) VALUES(?,?,?) ON CONFLICT(chat_id,user_id) DO UPDATE SET read_at=excluded.read_at').run(chat.id,user.id,now);db.prepare("UPDATE notifications SET read_at=? WHERE recipient=? AND target_type='message' AND target_id IN (SELECT id FROM messages WHERE chat_id=?)").run(now,user.id,chat.id);});
      } else {
        if(typeof input.typing!=='boolean')fail(400,'Typing must be a boolean.');
        if(input.typing)db.prepare('INSERT INTO chat_typing(chat_id,user_id,expires) VALUES(?,?,?) ON CONFLICT(chat_id,user_id) DO UPDATE SET expires=excluded.expires').run(chat.id,user.id,Date.now()+6000);
        else db.prepare('DELETE FROM chat_typing WHERE chat_id=? AND user_id=?').run(chat.id,user.id);
        db.prepare('DELETE FROM chat_typing WHERE expires<?').run(Date.now());
      }
      changed({chatId:chat.id,actorId:user.id});json(res,200,{ok:true});return true;
    }
    if(method==='GET'&&(match=path.match(/^\/api\/groups\/([^/]+)$/))) {json(res,200,{group:groupView(getGroup(match[1],user),user)});return true;}
    if(method==='POST'&&(match=path.match(/^\/api\/groups\/([^/]+)\/notifications$/))) {
      const group=getGroup(match[1],user),input=await body(req);if(typeof input.muted!=='boolean')fail(400,'Muted must be a boolean.');
      db.prepare('INSERT INTO group_notification_settings(group_id,user_id,muted) VALUES(?,?,?) ON CONFLICT(group_id,user_id) DO UPDATE SET muted=excluded.muted').run(group.id,user.id,Number(input.muted));changed({users:[user.id]});json(res,200,{ok:true});return true;
    }
    if(method==='POST'&&(match=path.match(/^\/api\/groups\/([^/]+)(?:\/(members|leave))?$/))) {
      const group=getGroup(match[1],user),input=await body(req),oldMembers=db.prepare('SELECT user_id FROM members WHERE group_id=?').all(group.id).map(m=>m.user_id);
      if(match[2]==='leave') {
        transaction(()=>{if(group.owner_id===user.id) {if(typeof input.transferTo!=='string'||input.transferTo===user.id||!oldMembers.includes(input.transferTo))fail(400,'Transfer ownership to an existing member before leaving.');if(group.adult&&!adultAllowed(account(input.transferTo)))fail(400,'Choose an eligible adult member.');db.prepare('UPDATE groups SET owner_id=? WHERE id=?').run(input.transferTo,group.id);db.prepare("UPDATE members SET role='owner' WHERE group_id=? AND user_id=?").run(group.id,input.transferTo);}db.prepare('DELETE FROM members WHERE group_id=? AND user_id=?').run(group.id,user.id);});
      } else if(match[2]==='members') {
        requireManager(group,user);const role=input.role || 'member';
        if(!['member','admin'].includes(role)||(role==='admin'&&group.owner_id!==user.id))fail(403,'Only the owner can appoint admins.');
        if(!Array.isArray(input.members)||!input.members.length||input.members.length>100)fail(400,'Choose 1–100 connected people.');
        const ids=[...new Set(input.members)];
        if(oldMembers.length+ids.filter(id=>!oldMembers.includes(id)).length>100)fail(400,'Groups support up to 100 members.');
        for(const id of ids) {
          if(!oldMembers.includes(id)) {if(!db.prepare('SELECT 1 FROM contacts WHERE owner=? AND target=?').get(user.id,id)||blocked(user.id,id))fail(400,'Choose a connected person.');if(group.adult&&!adultAllowed(account(id)))fail(403,'Adult groups require verified, opted-in adults.');}
          if(id===group.owner_id)fail(400,'The owner role cannot be changed here.');
          if(group.owner_id!==user.id&&db.prepare("SELECT 1 FROM members WHERE group_id=? AND user_id=? AND role='admin'").get(group.id,id))fail(403,'Only the owner can change another admin.');
        }
        transaction(()=>ids.forEach(id=>db.prepare('INSERT INTO members(group_id,user_id,role) VALUES(?,?,?) ON CONFLICT(group_id,user_id) DO UPDATE SET role=excluded.role').run(group.id,id,role)));
      } else {
        requireManager(group,user);const name=input.name===undefined ? group.name : textInput(input.name,'Group name',80),description=input.description===undefined ? group.description : textInput(input.description,'Description',500,true),avatar=input.avatarMediaId===undefined ? group.avatar_media_id : imageMedia(input.avatarMediaId,user,Boolean(group.adult));
        transaction(()=>{db.prepare('UPDATE groups SET name=?,description=?,avatar_media_id=? WHERE id=?').run(name,description,avatar,group.id);db.prepare("UPDATE chats SET title=? WHERE group_id=? AND kind='group'").run(name,group.id);});
      }
      const current=db.prepare('SELECT user_id FROM members WHERE group_id=?').all(group.id).map(m=>m.user_id);changed({users:[...oldMembers,...current]});json(res,200,{ok:true});return true;
    }
    if(method==='POST'&&(match=path.match(/^\/api\/groups\/([^/]+)\/members\/([^/]+)\/remove$/))) {
      const group=getGroup(match[1],user);requireManager(group,user);await body(req);const target=db.prepare('SELECT role FROM members WHERE group_id=? AND user_id=?').get(group.id,match[2]);
      if(!target)fail(404,'Member not found.');if(match[2]===group.owner_id)fail(403,'Group owners must transfer ownership before leaving.');if(target.role==='admin'&&group.owner_id!==user.id)fail(403,'Only the owner can remove an admin.');
      const recipients=db.prepare('SELECT user_id FROM members WHERE group_id=?').all(group.id).map(m=>m.user_id);db.prepare('DELETE FROM members WHERE group_id=? AND user_id=?').run(group.id,match[2]);changed({users:recipients});json(res,200,{ok:true});return true;
    }
    if(method==='POST'&&(match=path.match(/^\/api\/contacts\/([^/]+)\/remove$/))) {
      await body(req);if(!db.prepare('SELECT 1 FROM contacts WHERE owner=? AND target=?').get(user.id,match[1]))fail(404,'Connection not found.');transaction(()=>{db.prepare('DELETE FROM contacts WHERE (owner=? AND target=?) OR (owner=? AND target=?)').run(user.id,match[1],match[1],user.id);});changed({users:[user.id,match[1]]});json(res,200,{ok:true});return true;
    }
    if(method==='GET'&&path==='/api/invites') {json(res,200,{invites:db.prepare('SELECT * FROM invites WHERE owner=? ORDER BY expires DESC').all(user.id).map(i=>({id:i.token,category:i.category,expires:new Date(i.expires).toISOString(),used:Boolean(i.used),revoked:Boolean(i.revoked_at)}))});return true;}
    if(method==='POST'&&(match=path.match(/^\/api\/invites\/([^/]+)\/revoke$/))) {await body(req);const invite=db.prepare('SELECT * FROM invites WHERE token=? AND owner=?').get(match[1],user.id);if(!invite)fail(404,'Invitation not found.');db.prepare('UPDATE invites SET revoked_at=? WHERE token=?').run(stamp(),invite.token);changed({users:[user.id]});json(res,200,{ok:true});return true;}
    if(method==='GET'&&path==='/api/notifications') {json(res,200,notifications(user));return true;}
    if(method==='POST'&&(path==='/api/notifications/read'||path==='/api/notifications/read-all')) {
      const input=await body(req),now=stamp();
      if(path.endsWith('read-all'))db.prepare('UPDATE notifications SET read_at=? WHERE recipient=? AND read_at IS NULL').run(now,user.id);
      else {if(!Array.isArray(input.ids)||input.ids.length>100||input.ids.some(id=>typeof id!=='string'))fail(400,'Choose up to 100 notifications.');transaction(()=>input.ids.forEach(id=>db.prepare('UPDATE notifications SET read_at=? WHERE id=? AND recipient=?').run(now,id,user.id)));}
      changed({users:[user.id]});json(res,200,{ok:true});return true;
    }
    return false;
  }
  return {handle,person,session,preferences,groupView,pollView,messageView,chatView,postView,feed,mediaIds,attachPost,getMessage,notify,notifyMessage,notifications};
}
