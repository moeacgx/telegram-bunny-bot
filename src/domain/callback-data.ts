import type { CoverSource } from "../storage/settings-repository.js";

export function parseCoverSourceCallbackData(data: string): CoverSource | null {
  const parts = data.split(":");
  const candidate = parts[2];

  if (candidate === "ffmpeg" || candidate === "thumbnail") {
    return candidate;
  }

  return null;
}
