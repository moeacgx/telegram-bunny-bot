import test from "node:test";
import assert from "node:assert/strict";

import { renderCoverModeText, renderTaskDetailKeyboard, renderTaskDetailText } from "../../src/ui/render.js";

test("封面模式提示会展示 ffmpeg 第一帧来源", () => {
  const text = renderCoverModeText("ffmpeg");

  assert.match(text, /ffmpeg 第一帧/);
});

test("封面模式提示会展示 Telegram 缩略图来源", () => {
  const text = renderCoverModeText("thumbnail");

  assert.match(text, /Telegram 缩略图元数据/);
});

test("任务详情会展示 Direct Play URL 并提供复制按钮", () => {
  const task = {
    id: "task-1",
    userId: 1,
    chatId: 1,
    sourceMessageId: 1,
    statusMessageId: 1,
    originalCaption: "#编号APR091",
    parsedTitle: "#编号APR091",
    serialTag: "#编号APR091",
    fileId: "file-id",
    fileUniqueId: "file-unique-id",
    filePath: "/tmp/video.mp4",
    fileName: "video.mp4",
    fileSize: 100,
    mimeType: "video/mp4",
    bunnyVideoId: "video-guid",
    bunnyStatus: "uploaded",
    hlsUrl: "https://vz-test.b-cdn.net/video-guid/playlist.m3u8",
    directPlayUrl: "https://video.bunnycdn.com/play/397107/video-guid",
    progress: 100,
    status: "completed" as const,
    errorMessage: null,
    createdAt: "2026-04-09T00:00:00.000Z",
    updatedAt: "2026-04-09T00:00:01.000Z"
  };

  const text = renderTaskDetailText(task);
  const keyboard = renderTaskDetailKeyboard(task, 0);

  assert.match(text, /Direct Play URL：<code>https:\/\/video\.bunnycdn\.com\/play\/397107\/video-guid<\/code>/);
  assert.equal(keyboard.inline_keyboard[1]?.[0]?.text, "复制 Direct Play URL");
});
