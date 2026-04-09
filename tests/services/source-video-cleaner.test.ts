import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { SourceVideoCleaner } from "../../src/services/source-video-cleaner.js";

test("只会删除受管目录下 videos 子目录中的视频文件", async () => {
  const root = await mkdtemp(join(tmpdir(), "source-video-cleaner-"));
  const videosDir = join(root, "bot", "videos");
  const thumbnailsDir = join(root, "bot", "thumbnails");
  await mkdir(videosDir, { recursive: true });
  await mkdir(thumbnailsDir, { recursive: true });

  const videoPath = join(videosDir, "file_1.mp4");
  const thumbnailPath = join(thumbnailsDir, "file_1.jpg");
  await writeFile(videoPath, "video");
  await writeFile(thumbnailPath, "thumbnail");

  const cleaner = new SourceVideoCleaner({
    managedRoot: root
  });

  const deleted = await cleaner.cleanup(videoPath);
  const skipped = await cleaner.cleanup(thumbnailPath);

  assert.equal(deleted, true);
  assert.equal(skipped, false);
  await assert.rejects(access(videoPath));
  await access(thumbnailPath);
});

test("启动自检会清空受管目录下所有缓存视频，但保留非视频目录", async () => {
  const root = await mkdtemp(join(tmpdir(), "source-video-cleaner-"));
  const videosDir = join(root, "bot", "videos");
  const nestedVideosDir = join(root, "another-bot", "videos");
  const thumbnailsDir = join(root, "bot", "thumbnails");
  await mkdir(videosDir, { recursive: true });
  await mkdir(nestedVideosDir, { recursive: true });
  await mkdir(thumbnailsDir, { recursive: true });

  const firstVideoPath = join(videosDir, "file_1.mp4");
  const secondVideoPath = join(nestedVideosDir, "file_2.mp4");
  const thumbnailPath = join(thumbnailsDir, "file_3.jpg");
  await writeFile(firstVideoPath, "video1");
  await writeFile(secondVideoPath, "video2");
  await writeFile(thumbnailPath, "thumb");

  const cleaner = new SourceVideoCleaner({
    managedRoot: root
  });

  const deletedCount = await cleaner.cleanupAllCachedVideos();

  assert.equal(deletedCount, 2);
  await assert.rejects(access(firstVideoPath));
  await assert.rejects(access(secondVideoPath));
  await access(thumbnailPath);
});
