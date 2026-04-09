import "dotenv/config";

import { Bot } from "grammy";

import { createBot } from "./bot.js";
import { loadConfig } from "./config.js";
import { BunnyStreamClient } from "./integrations/bunny-stream-client.js";
import { TelegramFileResolver } from "./integrations/telegram-file-resolver.js";
import { AdjustableTaskQueue } from "./queue/adjustable-task-queue.js";
import { CoverExtractor } from "./services/cover-extractor.js";
import { CoverModeService } from "./services/cover-mode-service.js";
import { SourceVideoCleaner } from "./services/source-video-cleaner.js";
import { TelegramTaskNotifier } from "./services/telegram-task-notifier.js";
import { UploadProcessor } from "./services/upload-processor.js";
import { openDatabase } from "./storage/database.js";
import { SettingsRepository } from "./storage/settings-repository.js";
import { TaskRepository } from "./storage/task-repository.js";
import { UserModeRepository } from "./storage/user-mode-repository.js";

const config = loadConfig();
const database = openDatabase(config.storage.databasePath);
const settingsRepository = new SettingsRepository(database);
const taskRepository = new TaskRepository(database);
const userModeRepository = new UserModeRepository(database);
const settings = settingsRepository.getSettings();

const uploadQueue = new AdjustableTaskQueue({ concurrency: settings.uploadConcurrency });
const coverQueue = new AdjustableTaskQueue({ concurrency: settings.coverConcurrency });
const bunnyClient = new BunnyStreamClient({
  libraryId: config.bunny.libraryId,
  accessKey: config.bunny.accessKey
});
const sourceVideoCleaner = new SourceVideoCleaner({
  managedRoot: "/var/lib/telegram-bot-api"
});
const getNow = () => new Date();
let bot!: Bot;
const notifier = new TelegramTaskNotifier({
  taskRepository,
  telegramApi: {
    editMessageText: (...args) => bot.api.editMessageText(...args)
  },
  getNow
});

taskRepository.markActiveTasksFailed(config.app.startupFailureMessage, getNow().toISOString());
userModeRepository.clearExpiredModes(getNow());
await sourceVideoCleaner.cleanupAllCachedVideos();

bot = createBot({
  config,
  settingsRepository,
  taskRepository,
  userModeRepository,
  telegramFileResolver: new TelegramFileResolver(
    // @ts-expect-error 运行时会由 bot.api 提供 getFile
    { getFile: (...args: never[]) => bot.api.getFile(...args) },
    {
      apiRoot: config.telegram.apiRoot,
      botToken: config.telegram.botToken
    },
  ),
  uploadQueue,
  coverQueue,
  uploadProcessor: new UploadProcessor({
    taskRepository,
    bunnyClient,
    progressNotifier: notifier,
    sourceVideoCleaner,
    libraryId: config.bunny.libraryId,
    pullZoneHost: config.bunny.pullZoneHost,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms || config.bunny.pollIntervalMs)),
    getNow
  }),
  coverModeService: new CoverModeService(userModeRepository, {
    ttlMs: config.app.coverModeTtlMs
  }),
  coverExtractor: new CoverExtractor({
    ffmpegPath: config.app.ffmpegPath,
    tempDir: config.storage.tempDir
  }),
  notifier,
  getNow
});

void bot.start({
  allowed_updates: ["message", "callback_query"],
  onStart: () => {
    console.log("Telegram Bunny Bot started.");
  }
});
