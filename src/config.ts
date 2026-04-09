import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

export interface AppConfig {
  telegram: {
    botToken: string;
    apiRoot: string;
    allowedUserIds: Set<number>;
  };
  bunny: {
    libraryId: string;
    accessKey: string;
    pullZoneHost: string;
    pollIntervalMs: number;
  };
  storage: {
    dataDir: string;
    tempDir: string;
    databasePath: string;
  };
  app: {
    coverModeTtlMs: number;
    startupFailureMessage: string;
    ffmpegPath: string;
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const dataDir = resolve(env.DATA_DIR ?? ".data");
  const tempDir = resolve(env.TEMP_DIR ?? `${dataDir}/tmp`);
  const databasePath = resolve(env.DATABASE_PATH ?? `${dataDir}/app.sqlite`);
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(tempDir, { recursive: true });

  return {
    telegram: {
      botToken: required(env.TELEGRAM_BOT_TOKEN, "TELEGRAM_BOT_TOKEN"),
      apiRoot: normalizeRoot(env.TELEGRAM_API_ROOT ?? "http://telegram-bot-api:8081"),
      allowedUserIds: parseUserIds(required(env.TELEGRAM_ALLOWED_USER_IDS, "TELEGRAM_ALLOWED_USER_IDS"))
    },
    bunny: {
      libraryId: required(env.BUNNY_STREAM_LIBRARY_ID, "BUNNY_STREAM_LIBRARY_ID"),
      accessKey: required(env.BUNNY_STREAM_ACCESS_KEY, "BUNNY_STREAM_ACCESS_KEY"),
      pullZoneHost: required(env.BUNNY_PULL_ZONE_HOST, "BUNNY_PULL_ZONE_HOST"),
      pollIntervalMs: parsePositiveInteger(env.BUNNY_POLL_INTERVAL_MS, 3000)
    },
    storage: {
      dataDir,
      tempDir,
      databasePath
    },
    app: {
      coverModeTtlMs: parsePositiveInteger(env.COVER_MODE_TTL_MS, 10 * 60 * 1000),
      startupFailureMessage: env.STARTUP_FAILURE_MESSAGE ?? "服务已重启，未完成任务已标记为失败，请重新提交。",
      ffmpegPath: env.FFMPEG_PATH ?? "ffmpeg"
    }
  };
}

function required(value: string | undefined, name: string): string {
  const normalized = value?.trim();
  if (!normalized) {
    throw new Error(`缺少环境变量 ${name}`);
  }

  return normalized;
}

function parseUserIds(raw: string): Set<number> {
  const ids = raw
    .split(",")
    .map((item) => Number.parseInt(item.trim(), 10))
    .filter((item) => Number.isInteger(item));

  if (ids.length === 0) {
    throw new Error("TELEGRAM_ALLOWED_USER_IDS 至少需要一个有效用户 ID");
  }

  return new Set(ids);
}

function parsePositiveInteger(raw: string | undefined, fallback: number): number {
  const value = raw ? Number.parseInt(raw, 10) : fallback;
  if (!Number.isInteger(value) || value <= 0) {
    return fallback;
  }

  return value;
}

function normalizeRoot(root: string): string {
  return root.trim().replace(/\/+$/u, "");
}
