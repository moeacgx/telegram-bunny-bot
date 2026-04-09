import { buildDirectPlayUrl, buildHlsUrl } from "../domain/title.js";
import { SourceVideoCleaner } from "./source-video-cleaner.js";
import type { TaskRepository, UploadTaskRecord } from "../storage/task-repository.js";

export interface BunnyVideoState {
  status: number;
  encodeProgress: number;
}

export interface BunnyUploadClient {
  createVideo(title: string): Promise<{ videoId: string }>;
  uploadVideo(input: {
    videoId: string;
    filePath: string;
    fileSize: number | null;
    onProgress?: (progress: number) => Promise<void> | void;
  }): Promise<void>;
  getVideo(videoId: string): Promise<BunnyVideoState>;
}

export interface ProgressNotifier {
  notify(
    taskId: string,
    payload: {
      status: UploadTaskRecord["status"];
      progress: number;
      bunnyStatus?: string | null;
      errorMessage?: string | null;
      hlsUrl?: string | null;
    },
  ): Promise<void>;
}

interface UploadProcessorOptions {
  taskRepository: TaskRepository;
  bunnyClient: BunnyUploadClient;
  progressNotifier: ProgressNotifier;
  sourceVideoCleaner: SourceVideoCleaner;
  libraryId: string;
  pullZoneHost: string;
  sleep: (ms: number) => Promise<void>;
  getNow: () => Date;
}

export class UploadProcessor {
  public constructor(private readonly options: UploadProcessorOptions) {}

  public async process(taskId: string): Promise<void> {
    const task = this.options.taskRepository.getById(taskId);
    if (!task) {
      throw new Error(`任务不存在: ${taskId}`);
    }

    try {
      const { videoId } = await this.options.bunnyClient.createVideo(task.parsedTitle);
      this.saveTask({
        ...task,
        bunnyVideoId: videoId,
        status: "uploading",
        progress: 0,
        errorMessage: null
      });
      await this.notifySafely(task.id, {
        status: "uploading",
        progress: 0
      });

      await this.options.bunnyClient.uploadVideo({
        videoId,
        filePath: task.filePath,
        fileSize: task.fileSize,
        onProgress: async (progress) => {
          const currentTask = this.getRequiredTask(task.id);
          this.saveTask({
            ...currentTask,
            status: "uploading",
            progress,
            bunnyStatus: "uploading"
          });
          await this.notifySafely(task.id, {
            status: "uploading",
            progress,
            bunnyStatus: "uploading"
          });
        }
      });

      const completedTask = this.getRequiredTask(task.id);
      const hlsUrl = buildHlsUrl(this.options.pullZoneHost, videoId);
      const directPlayUrl = buildDirectPlayUrl(this.options.libraryId, videoId);
      this.saveTask({
        ...completedTask,
        status: "completed",
        progress: 100,
        bunnyStatus: "uploaded",
        hlsUrl,
        directPlayUrl,
        errorMessage: null
      });
      this.options.taskRepository.trimCompletedHistory(100);
      await this.notifySafely(task.id, {
        status: "completed",
        progress: 100,
        bunnyStatus: "uploaded",
        hlsUrl
      });
    } catch (error) {
      const currentTask = this.options.taskRepository.getById(task.id);
      const failedTask = currentTask ?? task;
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.saveTask({
        ...failedTask,
        status: "failed",
        errorMessage
      });
      await this.notifySafely(task.id, {
        status: "failed",
        progress: failedTask.progress,
        errorMessage
      });
    } finally {
      await this.cleanupSourceFile(task.filePath);
    }
  }

  private getRequiredTask(taskId: string): UploadTaskRecord {
    const task = this.options.taskRepository.getById(taskId);
    if (!task) {
      throw new Error(`任务不存在: ${taskId}`);
    }

    return task;
  }

  private saveTask(task: UploadTaskRecord): void {
    this.options.taskRepository.update({
      ...task,
      updatedAt: this.options.getNow().toISOString()
    });
  }

  private async notifySafely(
    taskId: string,
    payload: {
      status: UploadTaskRecord["status"];
      progress: number;
      bunnyStatus?: string | null;
      errorMessage?: string | null;
      hlsUrl?: string | null;
    },
  ): Promise<void> {
    try {
      await this.options.progressNotifier.notify(taskId, payload);
    } catch (error) {
      console.error("任务进度通知失败:", error);
    }
  }

  private async cleanupSourceFile(filePath: string): Promise<void> {
    try {
      await this.options.sourceVideoCleaner.cleanup(filePath);
    } catch (error) {
      console.error("源视频清理失败:", error);
    }
  }
}
