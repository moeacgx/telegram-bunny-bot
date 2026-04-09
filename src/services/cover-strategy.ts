import type { CoverSource } from "../storage/settings-repository.js";

export type CoverStrategySelection =
  | {
      ok: true;
      mode: "ffmpeg";
    }
  | {
      ok: true;
      mode: "thumbnail";
      thumbnailFileId: string;
    }
  | {
      ok: false;
      reason: "thumbnail-missing";
    };

export function selectCoverStrategy(input: {
  source: CoverSource;
  thumbnailFileId: string | null;
}): CoverStrategySelection {
  if (input.source === "ffmpeg") {
    return {
      ok: true,
      mode: "ffmpeg"
    };
  }

  if (input.thumbnailFileId) {
    return {
      ok: true,
      mode: "thumbnail",
      thumbnailFileId: input.thumbnailFileId
    };
  }

  return {
    ok: false,
    reason: "thumbnail-missing"
  };
}
