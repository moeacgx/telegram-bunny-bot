import test from "node:test";
import assert from "node:assert/strict";

import { parseCoverSourceCallbackData } from "../../src/domain/callback-data.js";

test("可以正确解析 ffmpeg 封面来源回调", () => {
  assert.equal(
    parseCoverSourceCallbackData("settings:cover_source:ffmpeg"),
    "ffmpeg",
  );
});

test("可以正确解析 thumbnail 封面来源回调", () => {
  assert.equal(
    parseCoverSourceCallbackData("settings:cover_source:thumbnail"),
    "thumbnail",
  );
});

test("无效的封面来源回调会返回 null", () => {
  assert.equal(parseCoverSourceCallbackData("settings:cover_source"), null);
  assert.equal(parseCoverSourceCallbackData("settings:cover_source:other"), null);
});
