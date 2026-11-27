import { useEffect, useRef, useState, type DragEvent } from "react";
import { FileText, Upload, X } from "lucide-react";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { docLabel, isProtected, OTHER_DOC, pluralDoc } from "@/lib/documents";
import { formatFileSize, plural, shortName } from "@/lib/format";
import {
  fileTypeOf,
  UPLOAD_EXTENSIONS,
  uploadProblem,
} from "@/lib/schemas/logistics";
import { cn } from "@/lib/utils";
import { UploadError, uploadFile } from "@/services/upload";
import { useTrips } from "@/stores/trips-context";
import type { DocVisibility, Trip } from "@/types/trip";

/** Folder for documents on the shared bucket. */
const DOCUMENT_FOLDER = "groupTripDocuments";

/** The most files one upload can take. */
const MAX_FILES = 10;

const BOOKING = "BOOKING_CONFIRMATION";
const TICKET = "TICKET";

const VISIBILITY_OPTIONS = [
  { value: "everyone", label: "All members" },
  { value: "organizers", label: "Organizers only" },
] as const satisfies readonly { value: DocVisibility; label: string }[];

interface UploadDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const UploadDialog = ({
  trip,
  open,
  onOpenChange,
}: UploadDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<Upload className="size-5" />}
    title="Upload documents"
    description="Booking confirmations, tickets and travel documents"
  >
    {/* Mounted only while open, so closing it stops any uploads. */}
    <UploadForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

interface Item {
  id: string;
  file: File;
  docType: string;
  /** 0–100. */
  progress: number;
  /** Set once the file is on the bucket. */
  url?: string;
  /** Why it can't be uploaded, or why uploading it failed. */
  problem?: string;
}

const withoutExtension = (filename: string) =>
  filename.replace(/\.[^.]+$/, "").slice(0, 60) || "Document";

/** A first guess at what a file is, from its name. */
function guessType(file: File) {
  if (/ticket/i.test(file.name)) return TICKET;
  if (/booking|confirm|reservation|hotel/i.test(file.name)) return BOOKING;
  return OTHER_DOC;
}

const UploadForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { addDocument } = useTrips();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [visibleTo, setVisibleTo] = useState<DocVisibility>(
    trip.docSettings.defaultVisibility,
  );
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  /** Uploads under way, so they can be stopped and waited for. */
  const uploads = useRef(
    new Map<string, { controller: AbortController; done: Promise<void> }>(),
  );
  /** Links to the files that have finished uploading, by item id. */
  const urls = useRef(new Map<string, string>());

  useEffect(() => {
    const current = uploads.current;
    return () => current.forEach((u) => u.controller.abort());
  }, []);

  const you = trip.members.find((m) => m.isYou);
  const required = trip.docSettings.required;
  const unavailable = required.filter(isProtected);
  const typeOptions = [
    { value: BOOKING, label: "Booking confirmation" },
    { value: TICKET, label: "Ticket" },
    ...required
      .filter((t) => !isProtected(t) && t !== BOOKING && t !== TICKET)
      .map((t) => ({ value: t, label: `Your ${docLabel(t).toLowerCase()}` })),
    { value: OTHER_DOC, label: "Other" },
  ];

  const update = (id: string, patch: Partial<Item>) =>
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const startUpload = (item: Item) => {
    const controller = new AbortController();
    const done = uploadFile(item.file, {
      folder: DOCUMENT_FOLDER,
      randomName: true,
      onProgress: (progress) => update(item.id, { progress }),
      signal: controller.signal,
    })
      .then((result) => {
        if (result.visibility !== "public") throw new Error("No link to save");
        urls.current.set(item.id, result.url);
        update(item.id, { url: result.url, progress: 100 });
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        update(item.id, {
          problem: e instanceof UploadError ? e.message : "Couldn't upload it",
        });
      })
      .finally(() => uploads.current.delete(item.id));
    uploads.current.set(item.id, { controller, done });
  };

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    const room = MAX_FILES - items.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) {
      setError(`You can upload up to ${MAX_FILES} files at a time`);
    }
    const added = picked.map((file): Item => ({
      id: crypto.randomUUID(),
      file,
      docType: guessType(file),
      progress: 0,
      problem: uploadProblem(file) ?? undefined,
    }));
    setItems((all) => [...all, ...added]);
    added.filter((i) => !i.problem).forEach(startUpload);
  };

  const remove = (id: string) => {
    uploads.current.get(id)?.controller.abort();
    uploads.current.delete(id);
    urls.current.delete(id);
    setItems((all) => all.filter((i) => i.id !== id));
  };

  const retry = (item: Item) => {
    update(item.id, { problem: undefined, progress: 0 });
    startUpload(item);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!saving) addFiles(e.dataTransfer.files);
  };

  const nameFor = (item: Item) =>
    required.includes(item.docType) && you
      ? `${docLabel(item.docType)} · ${shortName(you.name)}`
      : withoutExtension(item.file.name);

  const submit = async () => {
    setError("");
    if (!items.length) {
      setError("Add the files you want to upload");
      return;
    }
    if (items.some((i) => i.problem)) {
      setError("Remove the files that can't be uploaded, or try them again");
      return;
    }
    setSaving(true);
    await Promise.all([...uploads.current.values()].map((u) => u.done));

    // The list can't change while saving, so it's the one shown now.
    const saved: string[] = [];
    for (const item of items) {
      const url = urls.current.get(item.id);
      if (!url) continue;
      try {
        await addDocument(trip.id, {
          name: nameFor(item),
          fileType: fileTypeOf(item.file),
          url,
          docType: item.docType,
          visibleTo,
        });
        saved.push(item.id);
      } catch {
        break;
      }
    }
    setSaving(false);
    const left = items.length - saved.length;
    if (!left) {
      onDone();
      return;
    }
    saved.forEach((id) => urls.current.delete(id));
    setItems((all) => all.filter((i) => !saved.includes(i.id)));
    setError(
      saved.length
        ? `Uploaded ${plural(saved.length, "file")}. We couldn't save ${plural(left, "other")}. Try again.`
        : "We couldn't upload the documents. Try again.",
    );
  };

  const uploading = items.filter((i) => !i.url && !i.problem).length;
  const footer = items.length
    ? [
        plural(items.length, "file"),
        uploading && `${uploading} still uploading`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <FormAlert message={error} />
      <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
        Anyone who gets hold of a file's link can open it, even if it's for
        organizers only. Don't upload passports or IDs here.
      </p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!saving) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center transition-colors",
          dragging ? "border-blue-500 bg-blue-50" : "border-slate-300",
        )}
      >
        <Upload aria-hidden className="mb-1 size-5 text-blue-600" />
        <p className="text-sm text-slate-700">
          <button
            type="button"
            disabled={saving || items.length >= MAX_FILES}
            onClick={() => inputRef.current?.click()}
            className="cursor-pointer rounded font-medium text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Click to upload
          </button>{" "}
          or drag files here
        </p>
        <p className="text-xs text-slate-500">
          PDF, image or Word, up to 10 MB each
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={UPLOAD_EXTENSIONS.join(",")}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <FileRow
              key={item.id}
              item={item}
              typeOptions={typeOptions}
              disabled={saving}
              onType={(docType) => update(item.id, { docType })}
              onRemove={() => remove(item.id)}
              onRetry={() => retry(item)}
            />
          ))}
        </ul>
      )}
      {unavailable.length > 0 && (
        <p className="-mt-2 text-xs text-slate-500">
          {unavailable.map((t) => pluralDoc(docLabel(t))).join(" and ")} can't
          be uploaded here yet.
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <p aria-hidden className="text-sm text-slate-700">
          Who can see them
        </p>
        <SegmentedTabs
          label="Who can see them"
          options={VISIBILITY_OPTIONS}
          value={visibleTo}
          onChange={setVisibleTo}
          className="self-start"
        />
        <p className="text-xs text-slate-500">
          {visibleTo === "everyone"
            ? "Everyone on the trip can open them."
            : "Only organizers see them in the list."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p aria-live="polite" className="mr-auto text-xs text-slate-500">
          {footer}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button type="submit" isLoading={saving}>
          {items.length > 1 ? `Upload ${items.length} files` : "Upload"}
        </Button>
      </div>
    </form>
  );
};

interface FileRowProps {
  item: Item;
  typeOptions: { value: string; label: string }[];
  disabled: boolean;
  onType: (docType: string) => void;
  onRemove: () => void;
  onRetry: () => void;
}

const FileRow = ({
  item,
  typeOptions,
  disabled,
  onType,
  onRemove,
  onRetry,
}: FileRowProps) => {
  const { file, problem, url, progress } = item;
  const canRetry = !!problem && !uploadProblem(file);
  return (
    <li
      className={cn(
        "flex flex-col gap-2 rounded-lg border p-3",
        problem ? "border-red-200 bg-red-50/40" : "border-slate-200",
      )}
    >
      <div className="flex items-center gap-3">
        <FileText
          aria-hidden
          className="size-5 shrink-0 text-slate-400"
          strokeWidth={1.75}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-slate-900">
            {file.name}
          </span>
          <span className="block text-xs">
            <span className="text-slate-500">{formatFileSize(file.size)}</span>
            {" · "}
            {problem ? (
              <span className="text-red-600">{problem}</span>
            ) : url ? (
              <span className="text-green-600">Uploaded</span>
            ) : (
              <span className="text-slate-500">
                Uploading {Math.round(progress)}%
              </span>
            )}
            {canRetry && !disabled && (
              <>
                {" · "}
                <button
                  type="button"
                  onClick={onRetry}
                  className="cursor-pointer rounded font-medium text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  Try again
                </button>
              </>
            )}
          </span>
        </span>
        {!uploadProblem(file) && (
          <Select
            aria-label={`What ${file.name} is`}
            value={item.docType}
            disabled={disabled}
            onChange={(e) => onType(e.target.value)}
            className="h-9 w-44 text-sm"
          >
            {typeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
        <button
          type="button"
          aria-label={`Remove ${file.name}`}
          disabled={disabled}
          onClick={onRemove}
          className="cursor-pointer rounded p-1 text-slate-400 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X className="size-4" />
        </button>
      </div>
      {!url && !problem && (
        <ProgressBar value={progress / 100} label={`Uploading ${file.name}`} />
      )}
    </li>
  );
};
