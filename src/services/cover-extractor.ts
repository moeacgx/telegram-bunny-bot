import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { spawn } from "node:child_process";

interface CoverExtractorOptions {
  ffmpegPath: string;
  tempDir: string;
}

export class CoverExtractor {
  public constructor(private readonly options: CoverExtractorOptions) {}

  public async extractFirstFrame(inputPath: string): Promise<string> {
    const outputPath = join(this.options.tempDir, `${randomUUID()}.jpg`);

    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        this.options.ffmpegPath,
        ["-y", "-i", inputPath, "-frames:v", "1", "-q:v", "2", outputPath],
        {
          stdio: ["ignore", "pipe", "pipe"]
        },
      );

      let errorOutput = "";
      child.stderr.on("data", (chunk: Buffer | string) => {
        errorOutput += chunk.toString();
      });

      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) {
          resolve();
          return;
        }

        reject(new Error(errorOutput.trim() || `ffmpeg 退出码 ${code}`));
      });
    });

    return outputPath;
  }

  public async cleanup(filePath: string): Promise<void> {
    await rm(filePath, { force: true });
  }
}
