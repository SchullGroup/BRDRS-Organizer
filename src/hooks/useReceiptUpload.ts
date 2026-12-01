import { useEffect, useRef, useState } from "react";
import { RECEIPT_MAX_BYTES } from "@/lib/schemas/money";
import { uploadFile } from "@/services/upload";

/** Folder for receipts on the shared bucket. */
const RECEIPT_FOLDER = "groupTripReceipts";

/**
 * Uploads a receipt as a private file and returns its key: only people on
 * the trip can open it. Trying again doesn't send the same file twice, and
 * leaving the form stops an upload under way.
 */
export function useReceiptUpload() {
  const upload = useRef<AbortController | null>(null);
  const uploaded = useRef<{ file: File; key: string } | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => () => upload.current?.abort(), []);

  const uploadReceipt = async (file: File) => {
    if (uploaded.current?.file !== file) {
      setProgress(0);
      upload.current = new AbortController();
      const result = await uploadFile(file, {
        folder: RECEIPT_FOLDER,
        visibility: "private",
        maxBytes: RECEIPT_MAX_BYTES,
        onProgress: setProgress,
        signal: upload.current.signal,
      });
      if (result.visibility !== "private") throw new Error("No key to save");
      uploaded.current = { file, key: result.key };
    }
    return uploaded.current.key;
  };

  return { progress, uploadReceipt };
}
