import { InlineKeyboard } from "grammy";

import type { CoverSource } from "../storage/settings-repository.js";
import type { UploadTaskRecord } from "../storage/task-repository.js";

export interface MenuSummary {
  uploadConcurrency: number;
  coverConcurrency: number;
  coverSource: CoverSource;
  uploadActive: number;
  uploadPending: number;
  coverActive: number;
  coverPending: number;
}

export function renderMainMenuText(summary: MenuSummary): string {
  return [
    "🎯 <b>Telegram Bunny Bot</b>",
    "",
    "支持视频上传到 Bunny Stream，以及独立的视频封面提取。",
    "",
    `上传并发：${summary.uploadConcurrency}`,
    `封面并发：${summary.coverConcurrency}`,
    `封面方式：${formatCoverSource(summary.coverSource)}`,
    `上传运行中：${summary.uploadActive}`,
    `上传排队中：${summary.uploadPending}`,
    `封面运行中：${summary.coverActive}`,
    `封面排队中：${summary.coverPending}`
  ].join("\n");
}

export function renderMainMenuKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("最近任务", "menu:recent")
    .text("并发设置", "menu:settings")
    .row()
    .text("视频封面获取", "menu:cover");
}

export function renderSettingsText(
  uploadConcurrency: number,
  coverConcurrency: number,
  coverSource: CoverSource,
): string {
  return [
    "⚙️ <b>并发设置</b>",
    "",
    `当前上传并发：${uploadConcurrency}`,
    `当前封面并发：${coverConcurrency}`,
    `当前封面方式：${formatCoverSource(coverSource)}`,
    "",
    "点击下面按钮即可立即更新上传并发与封面获取方式。"
  ].join("\n");
}

export function renderSettingsKeyboard(selected: number, coverSource: CoverSource): InlineKeyboard {
  const values = [1, 3, 5, 8, 10];
  const keyboard = new InlineKeyboard();

  for (const value of values) {
    keyboard.text(value === selected ? `✅ ${value}` : String(value), `settings:upload:${value}`);
  }

  keyboard
    .row()
    .text(coverSource === "ffmpeg" ? "✅ ffmpeg 第一帧" : "ffmpeg 第一帧", "settings:cover_source:ffmpeg")
    .text(coverSource === "thumbnail" ? "✅ Telegram 缩略图" : "Telegram 缩略图", "settings:cover_source:thumbnail");

  keyboard.row().text("返回主菜单", "menu:start");
  return keyboard;
}

export function renderCoverModeText(coverSource: CoverSource): string {
  const currentMode = formatCoverSource(coverSource);
  const sourceDescription =
    coverSource === "thumbnail"
      ? "我会直接回发 Telegram 缩略图元数据，不额外下载完整视频。"
      : "我会读取视频并使用 ffmpeg 提取第一帧封面。";

  return [
    "🖼️ <b>视频封面获取模式</b>",
    "",
    "请在 10 分钟内发送或转发一个 Telegram 视频给我。",
    `当前封面方式：${currentMode}`,
    sourceDescription,
    "",
    "处理成功一次后会自动退出该模式。"
  ].join("\n");
}

export function renderCoverModeKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("取消封面模式", "cover:cancel")
    .row()
    .text("返回主菜单", "menu:start");
}

export function renderRecentTasksText(tasks: UploadTaskRecord[], page: number, totalPages: number): string {
  if (tasks.length === 0) {
    return "🗂️ <b>最近任务</b>\n\n暂无最近上传任务。";
  }

  const lines = [
    "🗂️ <b>最近任务</b>",
    `第 ${page + 1} / ${totalPages} 页`,
    ""
  ];

  for (const task of tasks) {
    lines.push(`• ${escapeHtml(task.parsedTitle)} ｜ ${formatTaskStatus(task.status)} ｜ ${task.progress}%`);
  }

  return lines.join("\n");
}

export function renderRecentTasksKeyboard(tasks: UploadTaskRecord[], page: number, totalPages: number): InlineKeyboard {
  const keyboard = new InlineKeyboard();

  for (const task of tasks) {
    keyboard.text(shortTitle(task.parsedTitle), `recent:detail:${task.id}:${page}`).row();
  }

  if (page > 0) {
    keyboard.text("上一页", `recent:page:${page - 1}`);
  }
  if (page < totalPages - 1) {
    keyboard.text("下一页", `recent:page:${page + 1}`);
  }
  if (page > 0 || page < totalPages - 1) {
    keyboard.row();
  }

  keyboard.text("返回主菜单", "menu:start");
  return keyboard;
}

export function renderTaskDetailText(task: UploadTaskRecord): string {
  const lines = [
    "📄 <b>任务详情</b>",
    "",
    `标题：${escapeHtml(task.parsedTitle)}`,
    `状态：${formatTaskStatus(task.status)}`,
    `进度：${task.progress}%`
  ];

  if (task.fileName) {
    lines.push(`文件：${escapeHtml(task.fileName)}`);
  }
  if (task.serialTag) {
    lines.push(`编号：${escapeHtml(task.serialTag)}`);
  }
  if (task.bunnyVideoId) {
    lines.push(`Bunny ID：<code>${escapeHtml(task.bunnyVideoId)}</code>`);
  }
  if (task.hlsUrl) {
    lines.push(`HLS：<code>${escapeHtml(task.hlsUrl)}</code>`);
  }
  if (task.directPlayUrl) {
    lines.push(`Direct Play URL：<code>${escapeHtml(task.directPlayUrl)}</code>`);
  }
  if (task.errorMessage) {
    lines.push(`错误：${escapeHtml(task.errorMessage)}`);
  }

  return lines.join("\n");
}

export function renderTaskDetailKeyboard(task: UploadTaskRecord, returnPage: number): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  if (task.hlsUrl) {
    keyboard.copyText("复制 HLS", task.hlsUrl).row();
  }
  if (task.directPlayUrl) {
    keyboard.copyText("复制 Direct Play URL", task.directPlayUrl).row();
  }

  keyboard.text("返回列表", `recent:page:${returnPage}`).row();
  keyboard.text("返回主菜单", "menu:start");
  return keyboard;
}

function shortTitle(title: string): string {
  return title.length > 20 ? `${title.slice(0, 20)}...` : title;
}

function formatTaskStatus(status: UploadTaskRecord["status"]): string {
  switch (status) {
    case "queued":
      return "排队中";
    case "uploading":
      return "上传中";
    case "transcoding":
      return "转码中";
    case "completed":
      return "已完成";
    case "failed":
      return "失败";
    default:
      return status;
  }
}

function formatCoverSource(coverSource: CoverSource): string {
  return coverSource === "thumbnail" ? "Telegram 缩略图元数据" : "ffmpeg 第一帧";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
