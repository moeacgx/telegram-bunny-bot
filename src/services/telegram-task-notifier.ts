import { InlineKeyboard } from "grammy";

import { shouldNotifyProgress, type ProgressSnapshot } from "../domain/progress-policy.js";
import type { TaskRepository, UploadTaskRecord } from "../storage/task-repository.js";

interface TelegramTaskNotifierOptions {
  taskRepository: TaskRepository;
  telegramApi: {
    editMessageText(
      chatId: number,
      messageId: number,
      text: string,
      options?: { reply_markup?: InlineKeyboard; parse_mode?: "HTML" },
    ): Promise<unknown>;
  };
  getNow: () => Date;
}

export class TelegramTaskNotifier {
  private readonly progressCache = new Map<string, ProgressSnapshot>();

  public constructor(private readonly options: TelegramTaskNotifierOptions) {}

  public async notify(
    taskId: string,
    payload: {
      status: UploadTaskRecord["status"];
      progress: number;
    },
  ): Promise<void> {
    const task = this.options.taskRepository.getById(taskId);
    if (!task) {
      return;
    }

    const now = this.options.getNow().getTime();
    const previous = this.progressCache.get(taskId) ?? null;
    const shouldNotify = shouldNotifyProgress({
      nextStage: payload.status,
      nextProgress: payload.progress,
      previous,
      now
    });

    if (!shouldNotify) {
      return;
    }

    await safeEditMessageText(
      this.options.telegramApi,
      task.chatId,
      task.statusMessageId,
      renderUploadTaskText(task),
      {
        reply_markup: renderUploadTaskKeyboard(task),
        parse_mode: "HTML"
      },
    );

    this.progressCache.set(taskId, {
      stage: payload.status,
      progress: payload.progress,
      notifiedAt: now
    });
  }
}

export function renderUploadTaskText(task: UploadTaskRecord): string {
  const lines = [
    "🎬 <b>上传任务</b>",
    `状态：${formatUploadStatus(task)}`,
    `标题：${escapeHtml(task.parsedTitle)}`,
    `进度：${task.progress}%`
  ];

  if (task.fileName) {
    lines.push(`文件：${escapeHtml(task.fileName)}`);
  }

  if (task.bunnyVideoId) {
    lines.push(`Bunny ID：<code>${escapeHtml(task.bunnyVideoId)}</code>`);
  }

  if (task.hlsUrl) {
    lines.push(`HLS：<code>${escapeHtml(task.hlsUrl)}</code>`);
  }

  if (task.errorMessage) {
    lines.push(`错误：${escapeHtml(task.errorMessage)}`);
  }

  return lines.join("\n");
}

export function renderUploadTaskKeyboard(task: UploadTaskRecord): InlineKeyboard {
  const keyboard = new InlineKeyboard();

  if (task.hlsUrl) {
    keyboard.copyText("复制 HLS", task.hlsUrl).row();
  }

  keyboard.text("最近任务", "menu:recent");
  return keyboard;
}

export async function safeEditMessageText(
  telegramApi: TelegramTaskNotifierOptions["telegramApi"],
  chatId: number,
  messageId: number,
  text: string,
  options?: { reply_markup?: InlineKeyboard; parse_mode?: "HTML" },
  sleep: (ms: number) => Promise<void> = defaultSleep,
): Promise<void> {
  let retryCount = 0;

  while (true) {
    try {
      await telegramApi.editMessageText(chatId, messageId, text, options);
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("message is not modified")) {
        return;
      }

      const retryAfterMs = getRetryAfterMs(error);
      if (retryAfterMs !== null && retryCount < 5) {
        retryCount += 1;
        await sleep(retryAfterMs);
        continue;
      }

      throw error;
    }
  }
}

function formatUploadStatus(task: UploadTaskRecord): string {
  switch (task.status) {
    case "queued":
      return "排队中";
    case "uploading":
      return /^https?:\/\//iu.test(task.filePath)
        ? "从 Telegram 拉流上传到 Bunny 中"
        : "从本地 Bot API 文件上传到 Bunny 中";
    case "transcoding":
      return "Bunny 转码中";
    case "completed":
      return "已完成";
    case "failed":
      return "失败";
    default:
      return task.status;
  }
}

function getRetryAfterMs(error: unknown): number | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  const parameters = Reflect.get(error, "parameters");
  if (!parameters || typeof parameters !== "object") {
    return null;
  }

  const retryAfter = Reflect.get(parameters, "retry_after");
  if (typeof retryAfter !== "number" || !Number.isFinite(retryAfter) || retryAfter <= 0) {
    return null;
  }

  return Math.ceil(retryAfter * 1000);
}

async function defaultSleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
