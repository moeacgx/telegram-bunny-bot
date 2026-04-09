import test from "node:test";
import assert from "node:assert/strict";

import { createInMemoryDatabase } from "../../src/storage/database.js";
import { SettingsRepository } from "../../src/storage/settings-repository.js";

test("设置仓库会返回默认并发配置", () => {
  const db = createInMemoryDatabase();
  const repository = new SettingsRepository(db);

  const settings = repository.getSettings();

  assert.equal(settings.uploadConcurrency, 5);
  assert.equal(settings.coverConcurrency, 2);
  assert.equal(settings.coverSource, "ffmpeg");
});

test("设置仓库会持久化上传并发配置", () => {
  const db = createInMemoryDatabase();
  const repository = new SettingsRepository(db);

  repository.setUploadConcurrency(8);

  assert.equal(repository.getSettings().uploadConcurrency, 8);
});

test("设置仓库会持久化封面获取方式", () => {
  const db = createInMemoryDatabase();
  const repository = new SettingsRepository(db);

  repository.setCoverSource("thumbnail");

  assert.equal(repository.getSettings().coverSource, "thumbnail");
});
