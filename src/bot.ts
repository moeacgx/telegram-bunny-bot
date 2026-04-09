import { randomUUID } from "node:crypto";

import { Bot, InlineKeyboard, InputFile } from "grammy";

import type { AppConfig } from "./config.js";
import { parseCoverSourceCallbackData } from "./domain/callback-data.js";
import { parseUploadTitle } from "./domain/title.js";
import type { TelegramFileResolver } from "./integrations/telegram-file-resolver.js";
import { AdjustableTaskQueue } from "./queue/adjustable-task-queue.js";
import { CoverExtractor } from "./services/cover-extractor.js";
import { CoverModeService } from "./services/cover-mode-service.js";
import { selectCoverStrategy } from "./services/cover-strategy.js";
import { safeEditMessageText, TelegramTaskNotifier } from "./services/telegram-task-notifier.js";
import { UploadProcessor } from "./services/upload-processor.js";
import { SettingsRepository, type AppSettings } from "./storage/settings-repository.js";
import { TaskRepository, type UploadTaskRecord } from "./storage/task-repository.js";
import { UserModeRepository } from "./storage/user-mode-repository.js";
import {
  renderCoverModeKeyboard,
  renderCoverModeText,
  renderMainMenuKeyboard,
  renderMainMenuText,
  renderRecentTasksKeyboard,
  renderRecentTasksText,
  renderSettingsKeyboard,
  renderSettingsText,
  renderTaskDetailKeyboard,
  renderTaskDetailText,
} from "./ui/render.js";

interface CreateBotOptions {
  config: AppConfig;
  settingsRepository: SettingsRepository;
  taskRepository: TaskRepository;
  userModeRepository: UserModeRepository;
  telegramFileResolver: TelegramFileResolver;
  uploadQueue: AdjustableTaskQueue;
  coverQueue: AdjustableTaskQueue;
  uploadProcessor: UploadProcessor;
  coverModeService: CoverModeService;
  coverExtractor: CoverExtractor;
  notifier: TelegramTaskNotifier;
  getNow: () => Date;
}

const RECENT_PAGE_SIZE = 10;
const RECENT_MAX_ITEMS = 100;

export function createBot(options: CreateBotOptions): Bot {
  const bot = new Bot(options.config.telegram.botToken, {
    client: {
      apiRoot: options.config.telegram.apiRoot
    }
  });

  bot.command("start", async (ctx) => {
    if (!isAllowedUser(ctx.from?.id, options.config)) {
      await replyUnauthorized(ctx);
      return;
    }

    await ctx.reply(renderMainMenuText(buildSummary(options)), {
      parse_mode: "HTML",
      reply_markup: renderMainMenuKeyboard()
    });
  });

  bot.command("recent", async (ctx) => {
    if (!isAllowedUser(ctx.from?.id, options.config)) {
      await replyUnauthorized(ctx);
      return;
    }

    await ctx.reply(...buildRecentPagePayload(options, 0));
  });

  bot.command("settings", async (ctx) => {
    if (!isAllowedUser(ctx.from?.id, options.config)) {
      await replyUnauthorized(ctx);
      return;
    }

    const settings = options.settingsRepository.getSettings();
    const [settingsText, settingsExtra] = renderSettingsScreen(settings);
    await ctx.reply(settingsText, settingsExtra);
  });

  bot.on("callback_query:data", async (ctx) => {
    if (!isAllowedUser(ctx.from?.id, options.config)) {
      await ctx.answerCallbackQuery({ text: "未授权", show_alert: true });
      return;
    }

    const data = ctx.callbackQuery.data;

    if (data === "menu:start") {
      await safeEditMessageText(
        ctx.api,
        ctx.chat!.id,
        ctx.callbackQuery.message!.message_id,
        renderMainMenuText(buildSummary(options)),
        {
          parse_mode: "HTML",
          reply_markup: renderMainMenuKeyboard()
        },
      );
      await ctx.answerCallbackQuery();
      return;
    }

    if (data === "menu:recent") {
      const [text, extra] = buildRecentPagePayload(options, 0);
      await safeEditMessageText(ctx.api, ctx.chat!.id, ctx.callbackQuery.message!.message_id, text, extra);
      await ctx.answerCallbackQuery();
      return;
    }

    if (data === "menu:settings") {
      const settings = options.settingsRepository.getSettings();
      const [settingsText, settingsExtra] = renderSettingsScreen(settings);
      await safeEditMessageText(
        ctx.api,
        ctx.chat!.id,
        ctx.callbackQuery.message!.message_id,
        settingsText,
        settingsExtra,
      );
      await ctx.answerCallbackQuery();
      return;
    }

    if (data === "menu:cover") {
      options.coverModeService.activate(ctx.from.id, options.getNow());
      const settings = options.settingsRepository.getSettings();
      await ctx.reply(renderCoverModeText(settings.coverSource), {
        parse_mode: "HTML",
        reply_markup: renderCoverModeKeyboard()
      });
      await ctx.answerCallbackQuery({ text: "已进入封面模式" });
      return;
    }

    if (data === "cover:cancel") {
      options.coverModeService.cancel(ctx.from.id);
      await safeEditMessageText(
        ctx.api,
        ctx.chat!.id,
        ctx.callbackQuery.message!.message_id,
        "🛑 已取消视频封面获取模式。",
        {
          reply_markup: new InlineKeyboard().text("返回主菜单", "menu:start")
        },
      );
      await ctx.answerCallbackQuery({ text: "已取消" });
      return;
    }

    if (data.startsWith("settings:upload:")) {
      const value = Number.parseInt(data.split(":")[2] ?? "", 10);
      if (Number.isInteger(value) && value > 0) {
        options.settingsRepository.setUploadConcurrency(value);
        options.uploadQueue.setConcurrency(value);
      }

      const settings = options.settingsRepository.getSettings();
      const [settingsText, settingsExtra] = renderSettingsScreen(settings);
      await safeEditMessageText(
        ctx.api,
        ctx.chat!.id,
        ctx.callbackQuery.message!.message_id,
        settingsText,
        settingsExtra,
      );
      await ctx.answerCallbackQuery({ text: `上传并发已更新为 ${settings.uploadConcurrency}` });
      return;
    }

    if (data.startsWith("settings:cover_source:")) {
      const nextSource = parseCoverSourceCallbackData(data);
      if (nextSource) {
        options.settingsRepository.setCoverSource(nextSource);
      }

      const settings = options.settingsRepository.getSettings();
      const [settingsText, settingsExtra] = renderSettingsScreen(settings);
      await safeEditMessageText(
        ctx.api,
        ctx.chat!.id,
        ctx.callbackQuery.message!.message_id,
        settingsText,
        settingsExtra,
      );
      await ctx.answerCallbackQuery({
        text: settings.coverSource === "thumbnail" ? "已切换为 Telegram 缩略图" : "已切换为 ffmpeg 第一帧"
      });
      return;
    }

    if (data.startsWith("recent:page:")) {
      const page = Number.parseInt(data.split(":")[2] ?? "0", 10) || 0;
      const [text, extra] = buildRecentPagePayload(options, page);
      await safeEditMessageText(ctx.api, ctx.chat!.id, ctx.callbackQuery.message!.message_id, text, extra);
      await ctx.answerCallbackQuery();
      return;
    }

    if (data.startsWith("recent:detail:")) {
      const [, , taskId, pageString] = data.split(":");
      const page = Number.parseInt(pageString ?? "0", 10) || 0;
      const task = options.taskRepository.getById(taskId ?? "");
      if (!task) {
        await ctx.answerCallbackQuery({ text: "任务不存在", show_alert: true });
        return;
      }

      await safeEditMessageText(
        ctx.api,
        ctx.chat!.id,
        ctx.callbackQuery.message!.message_id,
        renderTaskDetailText(task),
        {
          parse_mode: "HTML",
          reply_markup: renderTaskDetailKeyboard(task, page)
        },
      );
      await ctx.answerCallbackQuery();
      return;
    }

    await ctx.answerCallbackQuery();
  });

  bot.on("message:text", async (ctx) => {
    if (!isAllowedUser(ctx.from?.id, options.config)) {
      return;
    }

    if (ctx.message.text.startsWith("/")) {
      return;
    }

    if (options.coverModeService.isActive(ctx.from.id, options.getNow())) {
      const settings = options.settingsRepository.getSettings();
      await ctx.reply(renderCoverModeText(settings.coverSource), {
        parse_mode: "HTML",
        reply_markup: renderCoverModeKeyboard()
      });
    }
  });

  bot.on("message:video", async (ctx) => {
    if (!isAllowedUser(ctx.from?.id, options.config)) {
      await replyUnauthorized(ctx);
      return;
    }

    if (ctx.chat?.type !== "private") {
      await ctx.reply("当前版本只支持私聊使用。");
      return;
    }

    const now = options.getNow();
    if (options.coverModeService.isActive(ctx.from.id, now)) {
      await handleCoverVideo(ctx, options);
      return;
    }

    await handleUploadVideo(ctx, options);
  });

  bot.catch((error) => {
    console.error("Telegram bot error:", error.error);
  });

  return bot;
}

async function handleUploadVideo(ctx: any, options: CreateBotOptions): Promise<void> {
  const captionResult = parseUploadTitle(ctx.message.caption);
  if (!captionResult.ok) {
    await ctx.reply("❌ caption 不能为空，无法生成 Bunny 标题。");
    return;
  }

  const statusMessage = await ctx.reply("📥 已接收视频，正在准备上传任务...", {
    reply_markup: new InlineKeyboard().text("最近任务", "menu:recent")
  });

  void prepareUploadTask(ctx, options, {
    statusMessageId: statusMessage.message_id,
    parsedTitle: captionResult.title,
    serialTag: captionResult.serialTag
  }).catch((error: unknown) => {
    console.error("Prepare upload task failed:", error);
  });
}

async function handleCoverVideo(ctx: any, options: CreateBotOptions): Promise<void> {
  const settings = options.settingsRepository.getSettings();
  const selection = selectCoverStrategy({
    source: settings.coverSource,
    thumbnailFileId: ctx.message.video.thumbnail?.file_id ?? null
  });

  if (!selection.ok) {
    await ctx.reply(
      "❌ 当前封面方式为 Telegram 缩略图元数据，但该视频没有可用缩略图。你可以继续发送其他视频，或到设置页切回 ffmpeg 第一帧。",
      {
        reply_markup: renderCoverModeKeyboard()
      },
    );
    return;
  }

  const statusMessage = await ctx.reply(
    selection.mode === "thumbnail"
      ? "🖼️ 已接收视频，正在回发 Telegram 缩略图封面..."
      : "🖼️ 已接收视频，正在提取 ffmpeg 第一帧封面...",
  );

  void options.coverQueue.enqueue(async () => {
    let outputPath: string | null = null;
    try {
      if (selection.mode === "thumbnail") {
        const resolvedThumbnail = await options.telegramFileResolver.resolveFile({
          fileId: selection.thumbnailFileId,
          fileName: ctx.message.video.file_name ? `${ctx.message.video.file_name}.thumb.jpg` : "thumbnail.jpg"
        });
        const thumbnailBuffer = await options.telegramFileResolver.readFileBuffer(resolvedThumbnail.filePath);

        await ctx.api.sendPhoto(ctx.chat.id, new InputFile(thumbnailBuffer, resolvedThumbnail.fileName ?? "thumbnail.jpg"), {
          caption: ctx.message.video.file_name
            ? `封面获取完成：${ctx.message.video.file_name}`
            : "封面获取完成"
        });
      } else {
        const resolvedFile = await options.telegramFileResolver.resolveVideoFile({
          fileId: ctx.message.video.file_id,
          fileName: ctx.message.video.file_name ?? null,
          fileSize: ctx.message.video.file_size ?? null,
          mimeType: ctx.message.video.mime_type ?? null
        });

        outputPath = await options.coverExtractor.extractFirstFrame(resolvedFile.filePath);
        await ctx.api.sendPhoto(
          ctx.chat.id,
          new InputFile(outputPath),
          {
            caption: resolvedFile.fileName ? `封面提取完成：${resolvedFile.fileName}` : "封面提取完成"
          },
        );
      }

      options.coverModeService.cancel(ctx.from.id);
      await safeEditMessageText(
        ctx.api,
        ctx.chat.id,
        statusMessage.message_id,
        selection.mode === "thumbnail" ? "✅ Telegram 缩略图封面已发送。" : "✅ ffmpeg 第一帧封面已发送。",
        {
          reply_markup: new InlineKeyboard().text("再次获取封面", "menu:cover").row().text("返回主菜单", "menu:start")
        },
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await safeEditMessageText(
        ctx.api,
        ctx.chat.id,
        statusMessage.message_id,
        `❌ 视频封面获取失败：${message}\n\n当前封面模式仍保持开启，你可以继续发送其他视频，或手动取消。`,
        {
          reply_markup: renderCoverModeKeyboard()
        },
      );
    } finally {
      if (outputPath) {
        await options.coverExtractor.cleanup(outputPath);
      }
    }
  }).catch((error: unknown) => {
    console.error("Cover queue task failed:", error);
  });
}

function buildSummary(options: CreateBotOptions) {
  const settings = options.settingsRepository.getSettings();
  return {
    uploadConcurrency: settings.uploadConcurrency,
    coverConcurrency: settings.coverConcurrency,
    coverSource: settings.coverSource,
    uploadActive: options.uploadQueue.getActiveCount(),
    uploadPending: options.uploadQueue.getPendingCount(),
    coverActive: options.coverQueue.getActiveCount(),
    coverPending: options.coverQueue.getPendingCount()
  };
}

async function prepareUploadTask(
  ctx: any,
  options: CreateBotOptions,
  input: {
    statusMessageId: number;
    parsedTitle: string;
    serialTag: string | null;
  },
): Promise<void> {
  try {
    const resolvedFile = await options.telegramFileResolver.resolveVideoFile({
      fileId: ctx.message.video.file_id,
      fileName: ctx.message.video.file_name ?? null,
      fileSize: ctx.message.video.file_size ?? null,
      mimeType: ctx.message.video.mime_type ?? null
    });

    const record = createUploadTaskRecord({
      taskId: randomUUID(),
      userId: ctx.from.id,
      chatId: ctx.chat.id,
      sourceMessageId: ctx.message.message_id,
      statusMessageId: input.statusMessageId,
      caption: ctx.message.caption ?? null,
      parsedTitle: input.parsedTitle,
      serialTag: input.serialTag,
      fileId: ctx.message.video.file_id,
      fileUniqueId: ctx.message.video.file_unique_id,
      filePath: resolvedFile.filePath,
      fileName: resolvedFile.fileName,
      fileSize: resolvedFile.fileSize,
      mimeType: resolvedFile.mimeType,
      createdAt: options.getNow().toISOString()
    });

    options.taskRepository.insert(record);
    await options.notifier.notify(record.id, {
      status: record.status,
      progress: record.progress
    });

    void options.uploadQueue.enqueue(async () => {
      await options.uploadProcessor.process(record.id);
    }).catch((error: unknown) => {
      console.error("Upload queue task failed:", error);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await safeEditMessageText(
      ctx.api,
      ctx.chat.id,
      input.statusMessageId,
      `❌ 上传任务准备失败：${message}`,
      {
        reply_markup: new InlineKeyboard().text("返回主菜单", "menu:start")
      },
    );
  }
}

function renderSettingsScreen(settings: AppSettings): [string, { parse_mode: "HTML"; reply_markup: InlineKeyboard }] {
  return [
    renderSettingsText(settings.uploadConcurrency, settings.coverConcurrency, settings.coverSource),
    {
      parse_mode: "HTML",
      reply_markup: renderSettingsKeyboard(settings.uploadConcurrency, settings.coverSource)
    }
  ];
}

function buildRecentPagePayload(options: CreateBotOptions, page: number): [string, { parse_mode: "HTML"; reply_markup: InlineKeyboard }] {
  const allTasks = options.taskRepository.listRecent(RECENT_MAX_ITEMS);
  const totalPages = Math.max(1, Math.ceil(allTasks.length / RECENT_PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 0), totalPages - 1);
  const pageTasks = allTasks.slice(safePage * RECENT_PAGE_SIZE, safePage * RECENT_PAGE_SIZE + RECENT_PAGE_SIZE);

  return [
    renderRecentTasksText(pageTasks, safePage, totalPages),
    {
      parse_mode: "HTML",
      reply_markup: renderRecentTasksKeyboard(pageTasks, safePage, totalPages)
    }
  ];
}

function createUploadTaskRecord(input: {
  taskId: string;
  userId: number;
  chatId: number;
  sourceMessageId: number;
  statusMessageId: number;
  caption: string | null;
  parsedTitle: string;
  serialTag: string | null;
  fileId: string;
  fileUniqueId: string;
  filePath: string;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  createdAt: string;
}): UploadTaskRecord {
  return {
    id: input.taskId,
    userId: input.userId,
    chatId: input.chatId,
    sourceMessageId: input.sourceMessageId,
    statusMessageId: input.statusMessageId,
    originalCaption: input.caption,
    parsedTitle: input.parsedTitle,
    serialTag: input.serialTag,
    fileId: input.fileId,
    fileUniqueId: input.fileUniqueId,
    filePath: input.filePath,
    fileName: input.fileName,
    fileSize: input.fileSize,
    mimeType: input.mimeType,
    bunnyVideoId: null,
    bunnyStatus: null,
    hlsUrl: null,
    directPlayUrl: null,
    progress: 0,
    status: "queued",
    errorMessage: null,
    createdAt: input.createdAt,
    updatedAt: input.createdAt
  };
}

function isAllowedUser(userId: number | undefined, config: AppConfig): boolean {
  if (!userId) {
    return false;
  }

  return config.telegram.allowedUserIds.has(userId);
}

async function replyUnauthorized(ctx: { reply: (text: string) => Promise<unknown> }): Promise<void> {
  await ctx.reply("⛔ 你不在允许使用该机器人的白名单中。");
}
