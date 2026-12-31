/**
 * Uploads files to the shared S3 upload service (not BRDRS-BACKEND), using
 * its generic multipart flow: initialize → presigned part URLs → PUT each
 * 5 MB chunk straight to S3 → finalize. Same chunking and retries as
 * borders-admin's uploader, without axios.
 *
 * Public files get a plain link. Private files (passports, IDs) are stored
 * under private/{projectName}/ with no plain link: keep the returned `key`
 * and call getSignedUrl(key) each time someone opens the file.
 */
import { UPLOAD_BASE_URL, UPLOAD_PROJECT_NAME } from "@/config/env";

export type UploadVisibility = "public" | "private";

export interface UploadOptions {
  /** Folder on the bucket, letters only, e.g. "groupTripDocuments". */
  folder: string;
  visibility?: UploadVisibility;
  /** Store it under a random name, so its link is hard to guess. */
  randomName?: boolean;
  /** 0–100. */
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  /** Default 50 MB. */
  maxBytes?: number;
}

export type UploadedFile =
  | { visibility: "public"; key: string; url: string }
  | { visibility: "private"; key: string };

/** A failed upload, with a message that can be shown as is. */
export class UploadError extends Error {}

const MB = 1024 * 1024;
const CHUNK_SIZE = 5 * MB;
const CONCURRENCY = 5;
const MAX_ATTEMPTS = 6;
const DEFAULT_MAX_BYTES = 50 * MB;

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  heic: "image/heic",
  mp4: "video/mp4",
  zip: "application/zip",
};

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
};

const contentTypeOf = (file: File) =>
  file.type ||
  CONTENT_TYPES[extensionOf(file.name)] ||
  "application/octet-stream";

/**
 * Keys are {folder}/{name}, so a reused name would overwrite another file.
 * Private files always get a random one: the signed-link endpoint has no auth
 * yet, so their keys must be hard to guess.
 */
function storedName(file: File, randomName: boolean) {
  const ext = extensionOf(file.name);
  const suffix = ext ? `.${ext}` : "";
  const id = crypto.randomUUID();
  if (randomName) return id + suffix;
  const dot = file.name.lastIndexOf(".");
  const base = (dot === -1 ? file.name : file.name.slice(0, dot))
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 60);
  return `${base || "file"}-${id.slice(0, 8)}${suffix}`;
}

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal) {
  let response: Response;
  try {
    response = await fetch(`${UPLOAD_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new UploadError(
      "We couldn’t reach the upload service. Check your connection.",
    );
  }
  const data = (await response.json().catch(() => null)) as
    (T & { status?: boolean; message?: string }) | null;
  // The service's own words help when the file is the problem, not when the service is.
  if (response.status >= 500)
    throw new UploadError(
      "Files can’t be uploaded right now. Try again in a few minutes.",
    );
  if (!response.ok || !data || data.status === false) {
    throw new UploadError(
      data?.message || `Upload failed (HTTP ${response.status}).`,
    );
  }
  return data;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** PUTs one chunk to its presigned URL and resolves with the part's ETag. */
function putPart(
  url: string,
  chunk: Blob,
  onLoaded: (bytes: number) => void,
  signal?: AbortSignal,
) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const settle = () => signal?.removeEventListener("abort", abort);

    xhr.upload.onprogress = (event) => onLoaded(event.loaded);
    xhr.onload = () => {
      settle();
      const etag = xhr.getResponseHeader("ETag");
      if (xhr.status >= 200 && xhr.status < 300 && etag) {
        onLoaded(chunk.size);
        resolve(etag.replaceAll('"', ""));
      } else if (xhr.status >= 200 && xhr.status < 300) {
        // The bucket's CORS rules must expose ETag for multipart to work.
        reject(
          new UploadError(
            "Upload part succeeded but its ETag wasn’t readable.",
          ),
        );
      } else {
        reject(new UploadError(`Upload part failed (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => {
      settle();
      reject(new UploadError("Upload part failed. Check your connection."));
    };
    xhr.onabort = () => {
      settle();
      reject(new DOMException("Upload canceled", "AbortError"));
    };
    xhr.open("PUT", url);
    xhr.send(chunk);
  });
}

export async function uploadFile(
  file: File,
  {
    folder,
    visibility = "public",
    randomName = false,
    onProgress,
    signal,
    maxBytes = DEFAULT_MAX_BYTES,
  }: UploadOptions,
): Promise<UploadedFile> {
  if (file.size > maxBytes) {
    throw new UploadError(
      `That file is too big. Files must be ${maxBytes / MB} MB or less.`,
    );
  }

  const { fileId, fileKey } = await postJson<{
    fileId: string;
    fileKey: string;
  }>(
    "/multipart/initialize",
    {
      name: storedName(file, randomName || visibility === "private"),
      folderName: folder,
      contentType: contentTypeOf(file),
      visibility,
      ...(visibility === "private" && { projectName: UPLOAD_PROJECT_NAME }),
    },
    signal,
  );
  if (!fileId || !fileKey)
    throw new UploadError("The upload couldn’t be started.");

  const partCount = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
  const { parts } = await postJson<{
    parts: { signedUrl: string; PartNumber: number }[];
  }>(
    "/multipart/presigned-url",
    { uploadId: fileId, filePath: fileKey, parts: partCount },
    signal,
  );

  // Bytes sent per part, for one overall percentage. Finalizing is the last 5%.
  const loaded = new Map<number, number>();
  const report = () => {
    const sent = [...loaded.values()].reduce((sum, n) => sum + n, 0);
    onProgress?.(
      Math.round((Math.min(sent, file.size) / (file.size || 1)) * 95),
    );
  };
  report();

  const queue = [...parts];
  const uploaded: { PartNumber: number; ETag: string }[] = [];

  const worker = async () => {
    for (let part = queue.shift(); part; part = queue.shift()) {
      const start = (part.PartNumber - 1) * CHUNK_SIZE;
      const chunk = file.slice(start, start + CHUNK_SIZE);
      for (let attempt = 1; ; attempt++) {
        try {
          const etag = await putPart(
            part.signedUrl,
            chunk,
            (bytes) => {
              loaded.set(part!.PartNumber, bytes);
              report();
            },
            signal,
          );
          uploaded.push({ PartNumber: part.PartNumber, ETag: etag });
          break;
        } catch (error) {
          if (signal?.aborted || attempt >= MAX_ATTEMPTS) throw error;
          loaded.set(part.PartNumber, 0);
          await wait(2 ** attempt * 100);
        }
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, parts.length) }, worker),
  );

  const finalized = await postJson<{ data?: { Location?: string } }>(
    "/multipart/finalize",
    {
      fileId,
      fileKey,
      // S3 needs the parts in order; they finish out of order.
      parts: uploaded.sort((a, b) => a.PartNumber - b.PartNumber),
    },
    signal,
  );
  onProgress?.(100);

  if (visibility === "private") return { visibility, key: fileKey };
  const url = finalized.data?.Location;
  if (!url)
    throw new UploadError("Upload finished but no file link came back.");
  return { visibility, key: fileKey, url };
}

/**
 * A link to a private file that works for 5 minutes. Fetch one each time the
 * file is opened; don't store it.
 */
export async function getSignedUrl(key: string, signal?: AbortSignal) {
  let response: Response;
  try {
    response = await fetch(
      `${UPLOAD_BASE_URL}/signed-url?objectkey=${encodeURIComponent(key)}`,
      { signal },
    );
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new UploadError(
      "We couldn’t reach the file service. Check your connection.",
    );
  }
  const data = (await response.json().catch(() => null)) as {
    signed_url?: string;
    message?: string;
  } | null;
  if (response.status === 404)
    throw new UploadError("That file no longer exists.");
  if (!response.ok || !data?.signed_url) {
    throw new UploadError(data?.message || "We couldn’t open that file.");
  }
  return data.signed_url;
}
