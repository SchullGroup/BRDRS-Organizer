import { useRef, useState } from "react";
import { COVER_TYPES } from "@/lib/schemas/trip";
import { uploadFile } from "@/services/upload";

/** Folder for cover images on the shared bucket. */
const COVER_FOLDER = "groupTripCovers";

/**
 * A trip's cover image while it's being changed: the one it has, or a new
 * file to upload when the form is saved. `onFile` keeps the form's
 * `coverImage` value in step, so it can be checked.
 */
export function useCoverUpload(
  initialUrl: string | undefined,
  onFile: (file: File | null) => void,
) {
  /** The cover it started with, whatever the trip has since. */
  const [initial] = useState(initialUrl);
  const [savedUrl, setSavedUrl] = useState(initialUrl);
  /** Preview of a newly chosen cover. */
  const [preview, setPreview] = useState<string | null>(null);
  /** The uploaded cover, so trying again doesn't upload it twice. */
  const uploaded = useRef<{ file: File; url: string } | null>(null);

  const change = (file: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    // Removing takes off the saved cover too.
    if (!file) setSavedUrl(undefined);
    onFile(file);
    setPreview(
      file && COVER_TYPES.includes(file.type)
        ? URL.createObjectURL(file)
        : null,
    );
  };

  /** Uploads `file` if there is one; resolves to the cover's URL, if any. */
  const url = async (file: File | null) => {
    if (!file) return savedUrl;
    if (uploaded.current?.file !== file) {
      const result = await uploadFile(file, { folder: COVER_FOLDER });
      if (result.visibility !== "public") return undefined;
      uploaded.current = { file, url: result.url };
    }
    return uploaded.current?.url;
  };

  /** Back to the cover it started with. */
  const reset = () => {
    change(null);
    setSavedUrl(initial);
  };

  return {
    preview: preview ?? savedUrl ?? null,
    /** The saved cover was removed; a new file shows in the form's value. */
    removed: savedUrl !== initial,
    change,
    reset,
    url,
  };
}
