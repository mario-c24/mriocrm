import Database from 'better-sqlite3';
import path from 'node:path';

type DB = Database.Database;
const MIGRATIONS: { version: number; sql: string }[] = [
  { version: 1, sql: `
    CREATE TABLE clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL CHECK (length(trim(name)) > 0),
      company TEXT, email TEXT, phone TEXT,
      status TEXT NOT NULL DEFAULT 'nuevo' CHECK (status IN ('nuevo','potencial','activo','recurrente','inactivo','preferencial','pendiente_seguimiento')),
      notes TEXT, next_followup TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX idx_clients_status ON clients(status) WHERE deleted_at IS NULL;
    CREATE TABLE client_tags (
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      tag TEXT NOT NULL, PRIMARY KEY (client_id, tag)
    );
    CREATE TABLE audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      actor TEXT NOT NULL, action TEXT NOT NULL, entity TEXT, entity_id INTEGER, detail TEXT
    );
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  ` },
  { version: 2, sql: `
    CREATE TABLE chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation TEXT NOT NULL DEFAULT 'general',
      role TEXT NOT NULL CHECK (role IN ('user','assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX idx_chat_conv ON chat_messages(conversation, id);
    CREATE TABLE interactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('nota','llamada','correo','reunion','mensaje')),
      summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
      occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX idx_inter_client ON interactions(client_id, occurred_at DESC);
  ` }
];

export function openDatabase(root: string): DB {
  const db = new Database(path.join(root, 'Database', 'crm.sqlite'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

export function migrate(db: DB): void {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
  const done = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r: any) => r.version));
  for (const m of MIGRATIONS) {
    if (done.has(m.version)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (?, ?)').run(m.version, new Date().toISOString());
    })();
  }
}
