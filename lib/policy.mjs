export function ageAt(dob, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob || '')) return -1;
  const d = new Date(`${dob}T00:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== dob || d > now) return -1;
  return now.getUTCFullYear() - d.getUTCFullYear() -
    (now.getUTCMonth() < d.getUTCMonth() || (now.getUTCMonth() === d.getUTCMonth() && now.getUTCDate() < d.getUTCDate()) ? 1 : 0);
}

export function adultAllowed(user) {
  return Boolean(user && user.adult_verified === 1 && user.adult_opt_in === 1 && ageAt(user.dob) >= 18);
}

// Restriction is checked before ownership, family membership, or other audience rules.
export function contentAllowed(user, adult) {
  return Boolean(user && (!adult || adultAllowed(user)));
}

export function postAllowed(db, user, post) {
  if (!post || post.deleted_at || !contentAllowed(user, post.adult)) return false;
  if (post.author === user.id) return true;
  if (db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)').get(user.id, post.author, post.author, user.id)) return false;
  const contact = db.prepare('SELECT * FROM contacts WHERE owner=? AND target=?').get(post.author, user.id);
  if (!contact) return false;
  const audience = JSON.parse(post.audience);
  if (audience.type === 'connections') return true;
  if (audience.type === 'category') return contact.category === audience.category;
  if (audience.type === 'people') return audience.ids.includes(user.id);
  if (audience.type === 'group') {
    const group = db.prepare('SELECT g.* FROM groups g JOIN members m ON m.group_id=g.id WHERE g.id=? AND m.user_id=?').get(audience.groupId,user.id);
    return Boolean(group && contentAllowed(user,group.adult));
  }
  return false;
}

// Reuse this for message bodies, attachments, polls, replies and notifications.
export function messageAllowed(db, user, message) {
  if (!message || !user) return false;
  if (db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)').get(user.id, message.author, message.author, user.id)) return false;
  return chatAllowed(db, user, db.prepare('SELECT * FROM chats WHERE id=?').get(message.chat_id));
}

export function chatAllowed(db, user, chat) {
  if (!chat || !contentAllowed(user, chat.adult)) return false;
  if (chat.source_type === 'post') return postAllowed(db, user, db.prepare('SELECT * FROM posts WHERE id=?').get(chat.source_id));
  if (chat.source_type === 'message') {
    const source = db.prepare('SELECT author FROM messages WHERE id=?').get(chat.source_id);
    if (!source || db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)').get(user.id, source.author, source.author, user.id)) return false;
  }
  if (chat.group_id) return Boolean(db.prepare('SELECT 1 FROM members WHERE group_id=? AND user_id=?').get(chat.group_id, user.id));
  const members = db.prepare('SELECT user_id FROM chat_members WHERE chat_id=?').all(chat.id);
  if (!members.some(m => m.user_id === user.id)) return false;
  return !members.some(m => db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)').get(user.id, m.user_id, m.user_id, user.id));
}
