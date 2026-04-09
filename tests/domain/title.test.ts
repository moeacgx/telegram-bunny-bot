import test from "node:test";
import assert from "node:assert/strict";

import { buildDirectPlayUrl, buildHlsUrl, parseUploadTitle } from "../../src/domain/title.js";

test("从 caption 中提取 #编号 作为 Bunny 标题", () => {
  const result = parseUploadTitle("测试视频 #编号APR091 其他内容");

  assert.equal(result.ok, true);
  assert.equal(result.title, "#编号APR091");
  assert.equal(result.serialTag, "#编号APR091");
});

test("没有 #编号 时退化为整段 caption", () => {
  const result = parseUploadTitle("普通标题内容");

  assert.equal(result.ok, true);
  assert.equal(result.title, "普通标题内容");
  assert.equal(result.serialTag, null);
});

test("空 caption 会被拒绝", () => {
  const result = parseUploadTitle("   ");

  assert.equal(result.ok, false);
  assert.equal(result.reason, "caption-empty");
});

test("存在多个 #编号 时取第一个", () => {
  const result = parseUploadTitle("#编号APR091 和 #编号APR092");

  assert.equal(result.ok, true);
  assert.equal(result.title, "#编号APR091");
});

test("可以生成标准 HLS 地址", () => {
  const url = buildHlsUrl("vz-12345", "video-guid");

  assert.equal(url, "https://vz-12345.b-cdn.net/video-guid/playlist.m3u8");
});

test("可以生成标准 Direct Play URL", () => {
  const url = buildDirectPlayUrl("397107", "video-guid");

  assert.equal(url, "https://video.bunnycdn.com/play/397107/video-guid");
});
