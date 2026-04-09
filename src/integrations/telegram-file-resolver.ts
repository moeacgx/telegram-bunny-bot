import { readFile } from "node:fs/promises";
import { posix } from "node:path";

import type { Api } from "grammy";

interface TelegramFileResolverOptions {
  apiRoot: string;
  botToken: string;
}

export interface ResolvedTelegramFile {
  filePath: string;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
}

export class TelegramFileResolver {
  public constructor(
    private readonly api: Api,
    private readonly options: TelegramFileResolverOptions,
  ) {}

  public async resolveVideoFile(input: {
    fileId: string;
    fileName?: string | null;
    fileSize?: number | null;
    mimeType?: string | null;
  }): Promise<ResolvedTelegramFile> {
    return this.resolveFile(input);
  }

  public async resolveFile(input: {
    fileId: string;
    fileName?: string | null;
    fileSize?: number | null;
    mimeType?: string | null;
  }): Promise<ResolvedTelegramFile> {
    const file = await this.api.getFile(input.fileId);
    if (!file.file_path) {
      throw new Error("Telegram 未返回文件路径");
    }

    return {
      filePath: this.normalizeFilePath(file.file_path),
      fileName: input.fileName ?? null,
      fileSize: input.fileSize ?? null,
      mimeType: input.mimeType ?? null
    };
  }

  public async readFileBuffer(filePath: string): Promise<Buffer> {
    if (/^https?:\/\//iu.test(filePath)) {
      const response = await fetch(filePath);
      if (!response.ok) {
        throw new Error(`下载 Telegram 文件失败: ${response.status} ${response.statusText}`);
      }

      return Buffer.from(await response.arrayBuffer());
    }

    return readFile(filePath);
  }

  private normalizeFilePath(filePath: string): string {
    if (/^(?:[A-Za-z]:\\|\/)/u.test(filePath)) {
      return filePath;
    }

    if (/^https?:\/\//iu.test(filePath)) {
      return filePath;
    }

    const safePath = filePath
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    return `${this.options.apiRoot}/file/bot${this.options.botToken}/${posix.normalize(safePath)}`;
  }
}
