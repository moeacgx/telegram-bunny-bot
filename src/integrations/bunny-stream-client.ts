import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable, Transform } from "node:stream";

import type { BunnyUploadClient, BunnyVideoState } from "../services/upload-processor.js";

interface BunnyStreamClientOptions {
  libraryId: string;
  accessKey: string;
}

interface CreateVideoResponse {
  guid?: string;
  videoGuid?: string;
}

interface GetVideoResponse {
  status?: number;
  encodeProgress?: number;
}

export class BunnyStreamClient implements BunnyUploadClient {
  public constructor(private readonly options: BunnyStreamClientOptions) {}

  public async createVideo(title: string): Promise<{ videoId: string }> {
    const response = await fetch(this.buildApiUrl("/videos"), {
      method: "POST",
      headers: this.buildJsonHeaders(),
      body: JSON.stringify({ title })
    });

    if (!response.ok) {
      throw new Error(`创建 Bunny 视频失败: ${await readErrorBody(response)}`);
    }

    const payload = (await response.json()) as CreateVideoResponse;
    const videoId = payload.guid ?? payload.videoGuid;
    if (!videoId) {
      throw new Error("创建 Bunny 视频失败: 未返回 videoId");
    }

    return { videoId };
  }

  public async uploadVideo(input: {
    videoId: string;
    filePath: string;
    fileSize: number | null;
    onProgress?: (progress: number) => Promise<void> | void;
  }): Promise<void> {
    const source = await openUploadSource(input.filePath, input.fileSize);
    const totalBytes = source.totalBytes;
    let uploadedBytes = 0;

    const counted = source.stream.pipe(
      new Transform({
        transform(chunk, _encoding, callback) {
          uploadedBytes += chunk.length;
          if (input.onProgress && totalBytes > 0) {
            void Promise.resolve(input.onProgress(Math.min(100, Math.round((uploadedBytes / totalBytes) * 100))));
          }
          callback(null, chunk);
        }
      }),
    );

    const requestInit: RequestInit & { duplex?: "half" } = {
      method: "PUT",
      headers: {
        AccessKey: this.options.accessKey,
        Accept: "application/json",
        "Content-Type": "application/octet-stream",
        ...(totalBytes > 0 ? { "Content-Length": String(totalBytes) } : {})
      },
      body: Readable.toWeb(counted) as BodyInit,
      duplex: "half"
    };

    const response = await fetch(this.buildApiUrl(`/videos/${input.videoId}`), requestInit);

    if (!response.ok) {
      throw new Error(`上传 Bunny 视频失败: ${await readErrorBody(response)}`);
    }

    if (input.onProgress) {
      await Promise.resolve(input.onProgress(100));
    }
  }

  public async getVideo(videoId: string): Promise<BunnyVideoState> {
    const response = await fetch(this.buildApiUrl(`/videos/${videoId}`), {
      method: "GET",
      headers: {
        AccessKey: this.options.accessKey,
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`获取 Bunny 视频状态失败: ${await readErrorBody(response)}`);
    }

    const payload = (await response.json()) as GetVideoResponse;
    return {
      status: payload.status ?? 0,
      encodeProgress: payload.encodeProgress ?? 0
    };
  }

  private buildApiUrl(pathname: string): string {
    return `https://video.bunnycdn.com/library/${this.options.libraryId}${pathname}`;
  }

  private buildJsonHeaders(): HeadersInit {
    return {
      AccessKey: this.options.accessKey,
      Accept: "application/json",
      "Content-Type": "application/json"
    };
  }
}

async function openUploadSource(filePath: string, fileSize: number | null): Promise<{
  stream: NodeJS.ReadableStream;
  totalBytes: number;
}> {
  if (/^https?:\/\//iu.test(filePath)) {
    const response = await fetch(filePath);
    if (!response.ok || !response.body) {
      throw new Error(`下载 Telegram 文件失败: ${response.status} ${response.statusText}`);
    }

    const totalBytes = Number.parseInt(response.headers.get("content-length") ?? "", 10);
    return {
      stream: Readable.fromWeb(response.body as any),
      totalBytes: Number.isFinite(totalBytes) ? totalBytes : fileSize ?? 0
    };
  }

  const stats = await stat(filePath);
  return {
    stream: createReadStream(filePath),
    totalBytes: fileSize ?? stats.size
  };
}

async function readErrorBody(response: Response): Promise<string> {
  const text = await response.text();
  return text.trim() || `${response.status} ${response.statusText}`;
}
