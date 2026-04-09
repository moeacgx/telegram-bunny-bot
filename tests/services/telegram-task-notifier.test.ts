import test from "node:test";
import assert from "node:assert/strict";

import {
  renderUploadTaskText,
  safeEditMessageText
} from "../../src/services/telegram-task-notifier.js";

test("safeEditMessageText 遇到 message is not modified 时会静默返回", async () => {
  let called = 0;

  await safeEditMessageText(
    {
      async editMessageText() {
        called += 1;
        throw new Error("Bad Request: message is not modified");
      }
    },
    1,
    2,
    "hello",
  );

  assert.equal(called, 1);
});

test("safeEditMessageText 遇到 429 时会按 retry_after 等待后重试", async () => {
  const attempts: string[] = [];

  await safeEditMessageText(
    {
      async editMessageText() {
        attempts.push("edit");
        if (attempts.length === 1) {
          throw {
            error_code: 429,
            description: "Too Many Requests: retry after 4",
            parameters: {
              retry_after: 4
            }
          };
        }
      }
    },
    1,
    2,
    "hello",
    undefined,
    async (ms) => {
      attempts.push(`sleep:${ms}`);
    },
  );

  assert.deepEqual(attempts, ["edit", "sleep:4000", "edit"]);
});

test("上传中文案会提示当前是从 Telegram 拉流上传", () => {
  const text = renderUploadTaskText({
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
    filePath: "http://telegram-bot-api:8081/file/bot123/video.mp4",
    fileName: "video.mp4",
    fileSize: 1024,
    mimeType: "video/mp4",
    bunnyVideoId: "video-guid",
    bunnyStatus: null,
    hlsUrl: null,
    directPlayUrl: null,
    progress: 12,
    status: "uploading",
    errorMessage: null,
    createdAt: "2026-04-09T00:00:00.000Z",
    updatedAt: "2026-04-09T00:00:00.000Z"
  });

  assert.match(text, /从 Telegram 拉流上传到 Bunny 中/);
});
