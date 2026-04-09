import type { AppDatabase } from "./database.js";

export type UserModeKind = "cover";

export interface UserModeRecord {
  userId: number;
  mode: UserModeKind;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

type UserModeRow = {
  user_id: number;
  mode: UserModeKind;
  expires_at: string;
  created_at: string;
  updated_at: string;
};

export class UserModeRepository {
  public constructor(private readonly database: AppDatabase) {}

  public setMode(record: UserModeRecord): void {
    this.database
      .prepare(`
        INSERT INTO user_modes(user_id, mode, expires_at, created_at, updated_at)
        VALUES(?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          mode = excluded.mode,
          expires_at = excluded.expires_at,
          updated_at = excluded.updated_at
      `)
      .run(record.userId, record.mode, record.expiresAt, record.createdAt, record.updatedAt);
  }

  public getActiveMode(userId: number, now: Date): UserModeRecord | null {
    const row = this.database
      .prepare("SELECT * FROM user_modes WHERE user_id = ?")
      .get(userId) as UserModeRow | undefined;

    if (!row) {
      return null;
    }

    if (Date.parse(row.expires_at) <= now.getTime()) {
      this.clearMode(userId);
      return null;
    }

    return mapRow(row);
  }

  public clearMode(userId: number): void {
    this.database.prepare("DELETE FROM user_modes WHERE user_id = ?").run(userId);
  }

  public clearExpiredModes(now: Date): void {
    this.database.prepare("DELETE FROM user_modes WHERE expires_at <= ?").run(now.toISOString());
  }
}

function mapRow(row: UserModeRow): UserModeRecord {
  return {
    userId: row.user_id,
    mode: row.mode,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
