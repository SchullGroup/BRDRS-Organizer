import { LIVE } from "@/config/env";
import { uploadFile } from "@/services/upload";

/** Kept, so choosing the same picture twice doesn't send it twice. */
const sent = new Map<string, Promise<string>>();
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * A web address other people can open for a picture. One they just chose, or one from our library, only exists in this
 * browser, so it's uploaded first. Anything already online is left alone.
 */
export function hosted(src: string): Promise<string> {
  const here =
    /^(blob:|data:)/.test(src) ||
    (src.startsWith("/") && !src.startsWith("//")) ||
    src.startsWith(location.origin);
  if (!LIVE || !src || !here) return Promise.resolve(src);
  const going =
    sent.get(src) ??
    (async () => {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], `picture.${EXT[blob.type] ?? "jpg"}`, {
        type: blob.type,
      });
      const up = await uploadFile(file, {
        folder: "liveEvents",
        maxBytes: 15 * 1024 * 1024,
      });
      return up.visibility === "public" ? up.url : "";
    })();
  sent.set(src, going);
  // One that failed can be tried again.
  going.catch(() => sent.delete(src));
  return going;
}
