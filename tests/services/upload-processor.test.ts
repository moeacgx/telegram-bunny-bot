import test from "node:test";
import assert from "node:assert/strict";

import { createInMemoryDatabase } from "../../src/storage/database.js";
import { TaskRepository, type UploadTaskRecord } from "../../src/storage/task-repository.js";
import { UploadProcessor } from "../../src/services/upload-processor.js";

const taskNow = "2026-04-09T00:00:00.000Z";

function createTaskRecord(id: string): UploadTaskRecord {
  return {
    id,
    userId: 123,
    chatId: 456,
    sourceMessageId: 789,
    statusMessageId: 999,
    originalCaption: "测试 #编号APR091",
    parsedTitle: "#编号APR091",
    serialTag: "#编号APR091",
    fileId: "file-id",
    fileUniqueId: "file-unique-id",
    filePath: "/tmp/video.mp4",
    fileName: "video.mp4",
    fileSize: 4096,
    mimeType: "video/mp4",
    bunnyVideoId: null,
    bunnyStatus: null,
    hlsUrl: null,
    directPlayUrl: null,
    progress: 0,
    status: "queued",
    errorMessage: null,
    createdAt: taskNow,
    updatedAt: taskNow
  };
}

test("上传处理器会完成 Bunny 上传并生成 HLS 地址", async () => {
  const database = createInMemoryDatabase();
  const repository = new TaskRepository(database);
  const task = createTaskRecord("task-1");
  repository.insert(task);

  const events: string[] = [];
  const cleanedFilePaths: string[] = [];

  const processor = new UploadProcessor({
    taskRepository: repository,
    bunnyClient: {
      async createVideo(title) {
        assert.equal(title, "#编号APR091");
        return { videoId: "video-guid" };
      },
      async uploadVideo({ videoId, onProgress }) {
        assert.equal(videoId, "video-guid");
        onProgress?.(50);
        onProgress?.(100);
      },
      async getVideo(videoId) {
        assert.equal(videoId, "video-guid");
        throw new Error("上传完成后不应再查询转码状态");
      }
    },
    progressNotifier: {
      async notify(taskId, payload) {
        events.push(`${taskId}:${payload.status}:${payload.progress}`);
      }
    },
    sourceVideoCleaner: {
      async cleanup(filePath) {
        cleanedFilePaths.push(filePath);
      }
    },
    sleep: async () => undefined,
    getNow: () => new Date("2026-04-09T00:00:01.000Z"),
    pullZoneHost: "vz-test",
    libraryId: "397107"
  });

  await processor.process(task.id);

  const storedTask = repository.getById(task.id);
  assert.equal(storedTask?.status, "completed");
  assert.equal(storedTask?.progress, 100);
  assert.equal(storedTask?.bunnyVideoId, "video-guid");
  assert.equal(storedTask?.hlsUrl, "https://vz-test.b-cdn.net/video-guid/playlist.m3u8");
  assert.equal(storedTask?.directPlayUrl, "https://video.bunnycdn.com/play/397107/video-guid");
  assert.equal(events.some((event) => event.includes(":uploading:50")), true);
  assert.equal(events.some((event) => event.includes(":completed:100")), true);
  assert.deepEqual(cleanedFilePaths, ["/tmp/video.mp4"]);
});

test("上传处理器失败时会把任务标记为失败", async () => {
  const database = createInMemoryDatabase();
  const repository = new TaskRepository(database);
  const task = createTaskRecord("task-2");
  repository.insert(task);

  const processor = new UploadProcessor({
    taskRepository: repository,
    bunnyClient: {
      async createVideo() {
        throw new Error("boom");
      },
      async uploadVideo() {
        throw new Error("should-not-run");
      },
      async getVideo() {
        return { status: 5, encodeProgress: 0 };
      }
    },
    progressNotifier: {
      async notify() {}
    },
    sourceVideoCleaner: {
      async cleanup() {}
    },
    sleep: async () => undefined,
    getNow: () => new Date("2026-04-09T00:00:01.000Z"),
    pullZoneHost: "vz-test",
    libraryId: "397107"
  });

  await processor.process(task.id);

  const storedTask = repository.getById(task.id);
  assert.equal(storedTask?.status, "failed");
  assert.equal(storedTask?.errorMessage, "boom");
});

test("进度通知失败时不会让上传任务失败", async () => {
  const database = createInMemoryDatabase();
  const repository = new TaskRepository(database);
  const task = createTaskRecord("task-3");
  repository.insert(task);
  const cleanedFilePaths: string[] = [];

  const processor = new UploadProcessor({
    taskRepository: repository,
    bunnyClient: {
      async createVideo() {
        return { videoId: "video-guid" };
      },
      async uploadVideo({ onProgress }) {
        await onProgress?.(50);
      },
      async getVideo() {
        throw new Error("上传完成后不应再查询转码状态");
      }
    },
    progressNotifier: {
      async notify() {
        throw new Error("telegram 429");
      }
    },
    sourceVideoCleaner: {
      async cleanup(filePath) {
        cleanedFilePaths.push(filePath);
      }
    },
    sleep: async () => undefined,
    getNow: () => new Date("2026-04-09T00:00:01.000Z"),
    pullZoneHost: "vz-test",
    libraryId: "397107"
  });

  await processor.process(task.id);

  const storedTask = repository.getById(task.id);
  assert.equal(storedTask?.status, "completed");
  assert.equal(storedTask?.hlsUrl, "https://vz-test.b-cdn.net/video-guid/playlist.m3u8");
  assert.equal(storedTask?.directPlayUrl, "https://video.bunnycdn.com/play/397107/video-guid");
  assert.deepEqual(cleanedFilePaths, ["/tmp/video.mp4"]);
});

test("上传失败时也会清理源视频文件", async () => {
  const database = createInMemoryDatabase();
  const repository = new TaskRepository(database);
  const task = createTaskRecord("task-4");
  repository.insert(task);
  const cleanedFilePaths: string[] = [];

  const processor = new UploadProcessor({
    taskRepository: repository,
    bunnyClient: {
      async createVideo() {
        throw new Error("boom");
      },
      async uploadVideo() {
        throw new Error("should-not-run");
      },
      async getVideo() {
        return { status: 0, encodeProgress: 0 };
      }
    },
    progressNotifier: {
      async notify() {}
    },
    sourceVideoCleaner: {
      async cleanup(filePath) {
        cleanedFilePaths.push(filePath);
      }
    },
    sleep: async () => undefined,
    getNow: () => new Date("2026-04-09T00:00:01.000Z"),
    pullZoneHost: "vz-test",
    libraryId: "397107"
  });

  await processor.process(task.id);

  assert.deepEqual(cleanedFilePaths, ["/tmp/video.mp4"]);
});
