import type { AppDatabase } from "./database.js";

export type UploadTaskStatus =
  | "queued"
  | "uploading"
  | "transcoding"
  | "completed"
  | "failed";

export interface UploadTaskRecord {
  id: string;
  userId: number;
  chatId: number;
  sourceMessageId: number;
  statusMessageId: number;
  originalCaption: string | null;
  parsedTitle: string;
  serialTag: string | null;
  fileId: string;
  fileUniqueId: string;
  filePath: string;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  bunnyVideoId: string | null;
  bunnyStatus: string | null;
  hlsUrl: string | null;
  directPlayUrl: string | null;
  progress: number;
  status: UploadTaskStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

type UploadTaskRow = {
  id: string;
  user_id: number;
  chat_id: number;
  source_message_id: number;
  status_message_id: number;
  original_caption: string | null;
  parsed_title: string;
  serial_tag: string | null;
  file_id: string;
  file_unique_id: string;
  file_path: string;
  file_name: string | null;
  file_size: number | null;
  mime_type: string | null;
  bunny_video_id: string | null;
  bunny_status: string | null;
  hls_url: string | null;
  direct_play_url: string | null;
  progress: number;
  status: UploadTaskStatus;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};

const TERMINAL_STATUSES: UploadTaskStatus[] = ["completed", "failed"];

export class TaskRepository {
  public constructor(private readonly database: AppDatabase) {}

  public insert(task: UploadTaskRecord): void {
    this.database
      .prepare(`
        INSERT INTO tasks(
          id,
          user_id,
          chat_id,
          source_message_id,
          status_message_id,
          original_caption,
          parsed_title,
          serial_tag,
          file_id,
          file_unique_id,
          file_path,
          file_name,
          file_size,
          mime_type,
          bunny_video_id,
          bunny_status,
          hls_url,
          direct_play_url,
          progress,
          status,
          error_message,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        task.id,
        task.userId,
        task.chatId,
        task.sourceMessageId,
        task.statusMessageId,
        task.originalCaption,
        task.parsedTitle,
        task.serialTag,
        task.fileId,
        task.fileUniqueId,
        task.filePath,
        task.fileName,
        task.fileSize,
        task.mimeType,
        task.bunnyVideoId,
        task.bunnyStatus,
        task.hlsUrl,
        task.directPlayUrl,
        task.progress,
        task.status,
        task.errorMessage,
        task.createdAt,
        task.updatedAt
      );
  }

  public getById(id: string): UploadTaskRecord | null {
    const row = this.database.prepare("SELECT * FROM tasks WHERE id = ?").get(id) as UploadTaskRow | undefined;

    return row ? mapTaskRow(row) : null;
  }

  public listRecent(limit: number): UploadTaskRecord[] {
    const safeLimit = Math.max(1, Math.floor(limit));
    const rows = this.database
      .prepare(`
        SELECT * FROM tasks
        ORDER BY datetime(created_at) DESC, rowid DESC
        LIMIT ?
      `)
      .all(safeLimit) as UploadTaskRow[];

    return rows.map(mapTaskRow);
  }

  public update(task: UploadTaskRecord): void {
    this.database
      .prepare(`
        UPDATE tasks
        SET
          user_id = ?,
          chat_id = ?,
          source_message_id = ?,
          status_message_id = ?,
          original_caption = ?,
          parsed_title = ?,
          serial_tag = ?,
          file_id = ?,
          file_unique_id = ?,
          file_path = ?,
          file_name = ?,
          file_size = ?,
          mime_type = ?,
          bunny_video_id = ?,
          bunny_status = ?,
          hls_url = ?,
          direct_play_url = ?,
          progress = ?,
          status = ?,
          error_message = ?,
          created_at = ?,
          updated_at = ?
        WHERE id = ?
      `)
      .run(
        task.userId,
        task.chatId,
        task.sourceMessageId,
        task.statusMessageId,
        task.originalCaption,
        task.parsedTitle,
        task.serialTag,
        task.fileId,
        task.fileUniqueId,
        task.filePath,
        task.fileName,
        task.fileSize,
        task.mimeType,
        task.bunnyVideoId,
        task.bunnyStatus,
        task.hlsUrl,
        task.directPlayUrl,
        task.progress,
        task.status,
        task.errorMessage,
        task.createdAt,
        task.updatedAt,
        task.id
      );
  }

  public trimCompletedHistory(limit: number): void {
    const safeLimit = Math.max(0, Math.floor(limit));
    this.database
      .prepare(`
        DELETE FROM tasks
        WHERE id IN (
          SELECT id FROM tasks
          WHERE status IN (${TERMINAL_STATUSES.map(() => "?").join(", ")})
          ORDER BY datetime(created_at) DESC, rowid DESC
          LIMIT -1 OFFSET ?
        )
      `)
      .run(...TERMINAL_STATUSES, safeLimit);
  }

  public markActiveTasksFailed(errorMessage: string, updatedAt: string): void {
    this.database
      .prepare(`
        UPDATE tasks
        SET
          status = 'failed',
          error_message = ?,
          updated_at = ?
        WHERE status NOT IN (${TERMINAL_STATUSES.map(() => "?").join(", ")})
      `)
      .run(errorMessage, updatedAt, ...TERMINAL_STATUSES);
  }
}

function mapTaskRow(row: UploadTaskRow): UploadTaskRecord {
  return {
    id: row.id,
    userId: row.user_id,
    chatId: row.chat_id,
    sourceMessageId: row.source_message_id,
    statusMessageId: row.status_message_id,
    originalCaption: row.original_caption,
    parsedTitle: row.parsed_title,
    serialTag: row.serial_tag,
    fileId: row.file_id,
    fileUniqueId: row.file_unique_id,
    filePath: row.file_path,
    fileName: row.file_name,
    fileSize: row.file_size,
    mimeType: row.mime_type,
    bunnyVideoId: row.bunny_video_id,
    bunnyStatus: row.bunny_status,
    hlsUrl: row.hls_url,
    directPlayUrl: row.direct_play_url,
    progress: row.progress,
    status: row.status,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
