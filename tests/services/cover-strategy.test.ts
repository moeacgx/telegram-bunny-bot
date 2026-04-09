import test from "node:test";
import assert from "node:assert/strict";

import { selectCoverStrategy } from "../../src/services/cover-strategy.js";

test("ffmpeg 模式会要求下载原视频提取第一帧", () => {
  const result = selectCoverStrategy({
    source: "ffmpeg",
    thumbnailFileId: "thumb-file-id"
  });

  assert.deepEqual(result, {
    ok: true,
    mode: "ffmpeg"
  });
});

test("缩略图模式会直接使用 Telegram 缩略图 file_id", () => {
  const result = selectCoverStrategy({
    source: "thumbnail",
    thumbnailFileId: "thumb-file-id"
  });

  assert.deepEqual(result, {
    ok: true,
    mode: "thumbnail",
    thumbnailFileId: "thumb-file-id"
  });
});

test("缩略图模式下如果没有缩略图会返回错误", () => {
  const result = selectCoverStrategy({
    source: "thumbnail",
    thumbnailFileId: null
  });

  assert.deepEqual(result, {
    ok: false,
    reason: "thumbnail-missing"
  });
});
