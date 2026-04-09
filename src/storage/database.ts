import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type AppDatabase = DatabaseSync;

export function createInMemoryDatabase(): AppDatabase {
  const database = new DatabaseSync(":memory:");
  initializeDatabase(database);
  return database;
}

export function openDatabase(filePath: string): AppDatabase {
  mkdirSync(dirname(filePath), { recursive: true });
  const database = new DatabaseSync(filePath);
  initializeDatabase(database);
  return database;
}

function initializeDatabase(database: AppDatabase): void {
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      chat_id INTEGER NOT NULL,
      source_message_id INTEGER NOT NULL,
      status_message_id INTEGER NOT NULL,
      original_caption TEXT,
      parsed_title TEXT NOT NULL,
      serial_tag TEXT,
      file_id TEXT NOT NULL,
      file_unique_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_name TEXT,
      file_size INTEGER,
      mime_type TEXT,
      bunny_video_id TEXT,
      bunny_status TEXT,
      hls_url TEXT,
      direct_play_url TEXT,
      progress INTEGER NOT NULL,
      status TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

    CREATE TABLE IF NOT EXISTS user_modes (
      user_id INTEGER PRIMARY KEY,
      mode TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  ensureColumn(database, "tasks", "direct_play_url", "TEXT");
}

function ensureColumn(database: AppDatabase, tableName: string, columnName: string, columnDefinition: string): void {
  const rows = database.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (rows.some((row) => row.name === columnName)) {
    return;
  }

  database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
}
