import test from "node:test";
import assert from "node:assert/strict";

import { createInMemoryDatabase } from "../../src/storage/database.js";
import { UserModeRepository } from "../../src/storage/user-mode-repository.js";

test("用户模式仓库可以保存并读取有效模式", () => {
  const db = createInMemoryDatabase();
  const repository = new UserModeRepository(db);
  const now = new Date("2026-04-09T00:00:00.000Z");
  const expiresAt = new Date("2026-04-09T00:10:00.000Z");

  repository.setMode({
    userId: 123,
    mode: "cover",
    expiresAt: expiresAt.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  });

  const mode = repository.getActiveMode(123, now);

  assert.equal(mode?.mode, "cover");
  assert.equal(mode?.expiresAt, expiresAt.toISOString());
});

test("用户模式过期后不会再返回", () => {
  const db = createInMemoryDatabase();
  const repository = new UserModeRepository(db);

  repository.setMode({
    userId: 123,
    mode: "cover",
    expiresAt: "2026-04-09T00:10:00.000Z",
    createdAt: "2026-04-09T00:00:00.000Z",
    updatedAt: "2026-04-09T00:00:00.000Z"
  });

  const mode = repository.getActiveMode(123, new Date("2026-04-09T00:10:01.000Z"));

  assert.equal(mode, null);
});
