import test from "node:test";
import assert from "node:assert/strict";

import { createInMemoryDatabase } from "../../src/storage/database.js";
import { UserModeRepository } from "../../src/storage/user-mode-repository.js";
import { CoverModeService } from "../../src/services/cover-mode-service.js";

test("封面模式服务会为用户开启等待状态", () => {
  const database = createInMemoryDatabase();
  const repository = new UserModeRepository(database);
  const service = new CoverModeService(repository, { ttlMs: 10 * 60 * 1000 });
  const now = new Date("2026-04-09T00:00:00.000Z");

  service.activate(123, now);

  const mode = repository.getActiveMode(123, now);
  assert.equal(mode?.mode, "cover");
  assert.equal(mode?.expiresAt, "2026-04-09T00:10:00.000Z");
});

test("封面模式服务消费后会清除等待状态", () => {
  const database = createInMemoryDatabase();
  const repository = new UserModeRepository(database);
  const service = new CoverModeService(repository, { ttlMs: 10 * 60 * 1000 });
  const now = new Date("2026-04-09T00:00:00.000Z");

  service.activate(123, now);
  const active = service.consumeIfActive(123, now);

  assert.equal(active, true);
  assert.equal(repository.getActiveMode(123, now), null);
});

test("封面模式服务取消后不会再处于等待状态", () => {
  const database = createInMemoryDatabase();
  const repository = new UserModeRepository(database);
  const service = new CoverModeService(repository, { ttlMs: 10 * 60 * 1000 });
  const now = new Date("2026-04-09T00:00:00.000Z");

  service.activate(123, now);
  service.cancel(123);

  assert.equal(service.isActive(123, now), false);
});
