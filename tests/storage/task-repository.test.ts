import test from "node:test";
import assert from "node:assert/strict";

import { createInMemoryDatabase } from "../../src/storage/database.js";
import { TaskRepository } from "../../src/storage/task-repository.js";
import type { UploadTaskRecord } from "../../src/storage/task-repository.js";

const now = new Date("2026-04-09T00:00:00.000Z");

function createTask(overrides: Partial<UploadTaskRecord> = {}): UploadTaskRecord {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    userId: overrides.userId ?? 123,
    chatId: overrides.chatId ?? 456,
    sourceMessageId: overrides.sourceMessageId ?? 789,
    statusMessageId: overrides.statusMessageId ?? 101112,
    originalCaption: overrides.originalCaption ?? "caption",
    parsedTitle: overrides.parsedTitle ?? "标题",
    serialTag: overrides.serialTag ?? "#编号APR091",
    fileId: overrides.fileId ?? "file-id",
    fileUniqueId: overrides.fileUniqueId ?? "file-unique-id",
    filePath: overrides.filePath ?? "/tmp/video.mp4",
    fileName: overrides.fileName ?? "video.mp4",
    fileSize: overrides.fileSize ?? 1024,
    mimeType: overrides.mimeType ?? "video/mp4",
    bunnyVideoId: overrides.bunnyVideoId ?? null,
    bunnyStatus: overrides.bunnyStatus ?? null,
    hlsUrl: overrides.hlsUrl ?? null,
    directPlayUrl: overrides.directPlayUrl ?? null,
    progress: overrides.progress ?? 0,
    status: overrides.status ?? "queued",
    errorMessage: overrides.errorMessage ?? null,
    createdAt: overrides.createdAt ?? now.toISOString(),
    updatedAt: overrides.updatedAt ?? now.toISOString()
  };
}

test("任务仓库可以创建并读取任务", () => {
  const db = createInMemoryDatabase();
  const repository = new TaskRepository(db);
  const task = createTask();

  repository.insert(task);

  assert.deepEqual(repository.getById(task.id), task);
});

test("任务仓库会按时间倒序返回最近任务", () => {
  const db = createInMemoryDatabase();
  const repository = new TaskRepository(db);

  repository.insert(createTask({ id: "1", createdAt: "2026-04-09T00:00:00.000Z", updatedAt: "2026-04-09T00:00:00.000Z" }));
  repository.insert(createTask({ id: "2", createdAt: "2026-04-09T00:00:01.000Z", updatedAt: "2026-04-09T00:00:01.000Z" }));

  const recent = repository.listRecent(10);

  assert.deepEqual(recent.map((item) => item.id), ["2", "1"]);
});

test("任务仓库会只保留最近 100 条终态上传任务", () => {
  const db = createInMemoryDatabase();
  const repository = new TaskRepository(db);

  for (let index = 0; index < 102; index += 1) {
    repository.insert(
      createTask({
        id: String(index),
        status: "completed",
        createdAt: new Date(now.getTime() + index * 1000).toISOString(),
        updatedAt: new Date(now.getTime() + index * 1000).toISOString()
      }),
    );
  }
  repository.insert(createTask({ id: "running-task", status: "uploading" }));

  repository.trimCompletedHistory(100);

  const recent = repository.listRecent(200);

  assert.equal(recent.some((task) => task.id === "0"), false);
  assert.equal(recent.some((task) => task.id === "1"), false);
  assert.equal(recent.some((task) => task.id === "running-task"), true);
  assert.equal(recent.length, 101);
});
