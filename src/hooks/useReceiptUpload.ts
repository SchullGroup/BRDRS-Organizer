import { useEffect, useRef, useState } from "react";
import { RECEIPT_MAX_BYTES } from "@/lib/schemas/money";
import { uploadFile } from "@/services/upload";

/** Folder for receipts on the shared bucket. */
const RECEIPT_FOLDER = "groupTripReceipts";

/**
 * Uploads a receipt as a public file with a random name: the backend only
 * takes a link for it. Trying again doesn't send the same file twice, and
 * leaving the form stops an upload under way.
 */
export function useReceiptUpload() {
  const upload = useRef<AbortController | null>(null);
  const uploaded = useRef<{ file: File; url: string } | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => () => upload.current?.abort(), []);

  const uploadReceipt = async (file: File) => {
    if (uploaded.current?.file !== file) {
      setProgress(0);
      upload.current = new AbortController();
      const result = await uploadFile(file, {
        folder: RECEIPT_FOLDER,
        randomName: true,
        maxBytes: RECEIPT_MAX_BYTES,
        onProgress: setProgress,
        signal: upload.current.signal,
      });
      if (result.visibility !== "public") throw new Error("No link to save");
      uploaded.current = { file, url: result.url };
    }
    return uploaded.current.url;
  };

  return { progress, uploadReceipt };
}
