import type { AppDatabase } from "./database.js";

export type CoverSource = "ffmpeg" | "thumbnail";

export interface AppSettings {
  uploadConcurrency: number;
  coverConcurrency: number;
  coverSource: CoverSource;
}

const DEFAULT_SETTINGS: AppSettings = {
  uploadConcurrency: 5,
  coverConcurrency: 2,
  coverSource: "ffmpeg"
};

export class SettingsRepository {
  public constructor(private readonly database: AppDatabase) {}

  public getSettings(): AppSettings {
    return {
      uploadConcurrency: this.getNumericSetting("upload_concurrency", DEFAULT_SETTINGS.uploadConcurrency),
      coverConcurrency: this.getNumericSetting("cover_concurrency", DEFAULT_SETTINGS.coverConcurrency),
      coverSource: this.getCoverSourceSetting("cover_source", DEFAULT_SETTINGS.coverSource)
    };
  }

  public setUploadConcurrency(value: number): void {
    this.setNumericSetting("upload_concurrency", value);
  }

  public setCoverConcurrency(value: number): void {
    this.setNumericSetting("cover_concurrency", value);
  }

  public setCoverSource(value: CoverSource): void {
    const statement = this.database.prepare(`
      INSERT INTO settings(key, value)
      VALUES(?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    statement.run("cover_source", value);
  }

  private getNumericSetting(key: string, fallback: number): number {
    const statement = this.database.prepare("SELECT value FROM settings WHERE key = ?");
    const row = statement.get(key) as { value: string } | undefined;

    if (!row) {
      this.setNumericSetting(key, fallback);
      return fallback;
    }

    return Number.parseInt(row.value, 10);
  }

  private setNumericSetting(key: string, value: number): void {
    const statement = this.database.prepare(`
      INSERT INTO settings(key, value)
      VALUES(?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    statement.run(key, String(Math.max(1, Math.floor(value))));
  }

  private getCoverSourceSetting(key: string, fallback: CoverSource): CoverSource {
    const statement = this.database.prepare("SELECT value FROM settings WHERE key = ?");
    const row = statement.get(key) as { value: string } | undefined;

    if (!row) {
      this.setCoverSource(fallback);
      return fallback;
    }

    return row.value === "thumbnail" ? "thumbnail" : "ffmpeg";
  }
}
