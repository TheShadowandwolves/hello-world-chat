// Additive upgrades only: existing identifiers, content, memberships and files survive.
export function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
  if (!db.prepare('SELECT 1 FROM schema_migrations WHERE version=1').get()) {
  const columns = {
    users: ['adult_opt_in INTEGER NOT NULL DEFAULT 0', 'photo_media_id TEXT REFERENCES media(id)', "profile_visibility TEXT NOT NULL DEFAULT 'connections'"],
    groups: ['owner_id TEXT REFERENCES users(id)', "description TEXT NOT NULL DEFAULT ''", 'avatar_media_id TEXT REFERENCES media(id)'],
    members: ["role TEXT NOT NULL DEFAULT 'member'"],
    messages: ['reply_to TEXT REFERENCES messages(id)', 'edited_at TEXT', 'deleted_at TEXT'],
    posts: ['edited_at TEXT', 'deleted_at TEXT'],
    polls: ['closes_at TEXT'],
    invites: ['revoked_at TEXT'],
  };
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const [table, definitions] of Object.entries(columns)) {
      const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name));
      for (const definition of definitions) if (!existing.has(definition.split(' ')[0])) db.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS post_media(post_id TEXT NOT NULL REFERENCES posts(id),media_id TEXT NOT NULL REFERENCES media(id),position INTEGER NOT NULL,PRIMARY KEY(post_id,media_id));
      CREATE TABLE IF NOT EXISTS message_reactions(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),emoji TEXT NOT NULL,PRIMARY KEY(message_id,user_id,emoji));
      CREATE TABLE IF NOT EXISTS chat_reads(chat_id TEXT NOT NULL REFERENCES chats(id),user_id TEXT NOT NULL REFERENCES users(id),read_at TEXT NOT NULL,PRIMARY KEY(chat_id,user_id));
      CREATE TABLE IF NOT EXISTS chat_typing(chat_id TEXT NOT NULL REFERENCES chats(id),user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL,PRIMARY KEY(chat_id,user_id));
      CREATE TABLE IF NOT EXISTS preferences(user_id TEXT PRIMARY KEY REFERENCES users(id),theme TEXT NOT NULL DEFAULT 'system',notifications TEXT NOT NULL DEFAULT '{}');
      CREATE TABLE IF NOT EXISTS notifications(id TEXT PRIMARY KEY,recipient TEXT NOT NULL REFERENCES users(id),actor TEXT NOT NULL REFERENCES users(id),type TEXT NOT NULL,target_type TEXT NOT NULL,target_id TEXT NOT NULL,created TEXT NOT NULL,read_at TEXT);
      CREATE INDEX IF NOT EXISTS notifications_recipient ON notifications(recipient,created DESC);
      CREATE INDEX IF NOT EXISTS posts_cursor ON posts(created DESC,id DESC);
      CREATE INDEX IF NOT EXISTS messages_cursor ON messages(chat_id,created DESC,id DESC);
      INSERT OR IGNORE INTO post_media(post_id,media_id,position) SELECT id,media_id,0 FROM posts WHERE media_id IS NOT NULL;
      UPDATE groups SET owner_id=(SELECT user_id FROM members WHERE group_id=groups.id ORDER BY rowid LIMIT 1) WHERE owner_id IS NULL;
      UPDATE members SET role='owner' WHERE user_id=(SELECT owner_id FROM groups WHERE id=members.group_id);
    `);
    db.prepare('INSERT INTO schema_migrations(version,applied_at) VALUES(1,?)').run(new Date().toISOString());
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  if (!db.prepare('SELECT 1 FROM schema_migrations WHERE version=2').get()) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('CREATE TABLE IF NOT EXISTS group_notification_settings(group_id TEXT NOT NULL REFERENCES groups(id),user_id TEXT NOT NULL REFERENCES users(id),muted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(group_id,user_id))');
      db.prepare('INSERT INTO schema_migrations(version,applied_at) VALUES(2,?)').run(new Date().toISOString());
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
}
