import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { TelegramFileResolver } from "../../src/integrations/telegram-file-resolver.js";

test("可以把 Telegram 缩略图 file_id 解析为可访问文件地址", async () => {
  const resolver = new TelegramFileResolver(
    {
      async getFile(fileId: string) {
        assert.equal(fileId, "thumb-file-id");
        return {
          file_id: fileId,
          file_unique_id: "unique-id",
          file_path: "photos/thumb.jpg"
        };
      }
    } as any,
    {
      apiRoot: "http://telegram-bot-api:8081",
      botToken: "123:abc"
    },
  );

  const resolved = await resolver.resolveFile({
    fileId: "thumb-file-id",
    fileName: "thumb.jpg"
  });

  assert.equal(resolved.filePath, "http://telegram-bot-api:8081/file/bot123:abc/photos/thumb.jpg");
  assert.equal(resolved.fileName, "thumb.jpg");
});

test("可以直接把本地缩略图读入内存 Buffer", async () => {
  const root = await mkdtemp(join(tmpdir(), "telegram-file-resolver-"));
  const thumbnailPath = join(root, "thumb.jpg");
  await writeFile(thumbnailPath, Buffer.from([1, 2, 3, 4]));

  const resolver = new TelegramFileResolver(
    {
      async getFile() {
        throw new Error("这个测试不会调用 getFile");
      }
    } as any,
    {
      apiRoot: "http://telegram-bot-api:8081",
      botToken: "123:abc"
    },
  );

  const buffer = await resolver.readFileBuffer(thumbnailPath);

  assert.deepEqual([...buffer], [1, 2, 3, 4]);
});
