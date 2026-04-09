import { readdir, rm } from "node:fs/promises";
import { basename, dirname, normalize, resolve, sep } from "node:path";

interface SourceVideoCleanerOptions {
  managedRoot: string;
}

export class SourceVideoCleaner {
  private readonly managedRoot: string;

  public constructor(options: SourceVideoCleanerOptions) {
    this.managedRoot = resolve(options.managedRoot);
  }

  public async cleanup(filePath: string | null | undefined): Promise<boolean> {
    if (!filePath || !this.isManagedVideoPath(filePath)) {
      return false;
    }

    await rm(filePath, { force: true });
    return true;
  }

  public async cleanupAllCachedVideos(): Promise<number> {
    const videoDirs = await this.findVideoDirectories(this.managedRoot);
    let deletedCount = 0;

    for (const videoDir of videoDirs) {
      const entries = await readdir(videoDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) {
          continue;
        }

        await rm(joinSafe(videoDir, entry.name), { force: true });
        deletedCount += 1;
      }
    }

    return deletedCount;
  }

  private async findVideoDirectories(currentPath: string): Promise<string[]> {
    const entries = await safeReadDir(currentPath);
    const result: string[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      const nextPath = joinSafe(currentPath, entry.name);
      if (entry.name === "videos") {
        result.push(nextPath);
        continue;
      }

      result.push(...await this.findVideoDirectories(nextPath));
    }

    return result;
  }

  private isManagedVideoPath(filePath: string): boolean {
    if (/^https?:\/\//iu.test(filePath)) {
      return false;
    }

    const normalizedPath = resolve(filePath);
    const relativePath = normalizedPath.slice(this.managedRoot.length);
    const isInsideManagedRoot =
      normalizedPath === this.managedRoot ||
      normalizedPath.startsWith(this.managedRoot + sep);

    if (!isInsideManagedRoot) {
      return false;
    }

    const normalizedRelativePath = normalize(relativePath);
    return normalizedRelativePath.includes(`${sep}videos${sep}`) && basename(dirname(normalizedPath)) === "videos";
  }
}

function joinSafe(parent: string, child: string): string {
  return resolve(parent, child);
}

async function safeReadDir(currentPath: string) {
  try {
    return await readdir(currentPath, { withFileTypes: true });
  } catch (error) {
    if (isNotFoundError(error)) {
      return [];
    }

    throw error;
  }
}

function isNotFoundError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "ENOENT";
}
