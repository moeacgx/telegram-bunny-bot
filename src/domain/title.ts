const SERIAL_TAG_PATTERN = /#编号[0-9A-Za-z_-]+/u;

export type UploadTitleParseResult =
  | {
      ok: true;
      title: string;
      serialTag: string | null;
    }
  | {
      ok: false;
      title: null;
      serialTag: null;
      reason: "caption-empty";
    };

export function parseUploadTitle(caption: string | null | undefined): UploadTitleParseResult {
  const normalizedCaption = caption?.trim() ?? "";

  if (!normalizedCaption) {
    return {
      ok: false,
      title: null,
      serialTag: null,
      reason: "caption-empty"
    };
  }

  const serialTag = normalizedCaption.match(SERIAL_TAG_PATTERN)?.[0] ?? null;

  return {
    ok: true,
    title: serialTag ?? normalizedCaption,
    serialTag
  };
}

export function buildHlsUrl(pullZoneHost: string, videoId: string): string {
  const normalizedHost = pullZoneHost
    .trim()
    .replace(/^https?:\/\//u, "")
    .replace(/\/+$/u, "");
  const host = normalizedHost.endsWith(".b-cdn.net") ? normalizedHost : `${normalizedHost}.b-cdn.net`;

  return `https://${host}/${videoId}/playlist.m3u8`;
}

export function buildDirectPlayUrl(libraryId: string, videoId: string): string {
  return `https://video.bunnycdn.com/play/${libraryId.trim()}/${videoId}`;
}
