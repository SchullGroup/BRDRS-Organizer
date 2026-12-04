import { useEffect, useRef, useState, type DragEvent } from "react";
import { FileText, Upload, X } from "lucide-react";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { docLabel, isProtected, OTHER_DOC } from "@/lib/documents";
import { firstName, formatFileSize, plural, shortName } from "@/lib/format";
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
  /** The private file's key, once it's on the bucket. */
  key?: string;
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
  /** Keys of the files that have finished uploading, by item id. */
  const keys = useRef(new Map<string, string>());

  useEffect(() => {
    const current = uploads.current;
    return () => current.forEach((u) => u.controller.abort());
  }, []);

  const you = trip.members.find((m) => m.isYou);
  /** Whose documents they are: yours, or someone's you're adding them for. */
  const [ownerId, setOwnerId] = useState(you?.id ?? "");
  // People without an account can't upload yet, so organizers do it for them.
  const owners = trip.members.filter((m) => m.isYou || m.rsvp !== "declined");
  const owner = trip.members.find((m) => m.id === ownerId);
  const whose = !owner || owner.isYou ? "Your" : `${firstName(owner.name)}'s`;
  const required = trip.docSettings.required;
  const typeOptions = [
    { value: BOOKING, label: "Booking confirmation" },
    { value: TICKET, label: "Ticket" },
    ...required
      .filter((t) => t !== BOOKING && t !== TICKET)
      .map((t) => ({
        value: t,
        label: `${whose} ${docLabel(t).toLowerCase()}`,
      })),
    { value: OTHER_DOC, label: "Other" },
  ];
  const someProtected = items.some((i) => isProtected(trip, i.docType));

  const update = (id: string, patch: Partial<Item>) =>
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const startUpload = (item: Item) => {
    const controller = new AbortController();
    // Private, so a file opens only for people allowed to see it.
    const done = uploadFile(item.file, {
      folder: DOCUMENT_FOLDER,
      visibility: "private",
      onProgress: (progress) => update(item.id, { progress }),
      signal: controller.signal,
    })
      .then(({ key }) => {
        keys.current.set(item.id, key);
        update(item.id, { key, progress: 100 });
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
    keys.current.delete(id);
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
    required.includes(item.docType) && owner
      ? `${docLabel(item.docType)} · ${shortName(owner.name)}`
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
      const objectKey = keys.current.get(item.id);
      if (!objectKey) continue;
      try {
        await addDocument(trip.id, {
          name: nameFor(item),
          fileType: fileTypeOf(item.file),
          objectKey,
          fileSize: item.file.size,
          docType: item.docType,
          visibleTo,
          ownerId: owner && !owner.isYou ? owner.id : undefined,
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
    saved.forEach((id) => keys.current.delete(id));
    setItems((all) => all.filter((i) => !saved.includes(i.id)));
    setError(
      saved.length
        ? `Uploaded ${plural(saved.length, "file")}. We couldn't save ${plural(left, "other")}. Try again.`
        : "We couldn't upload the documents. Try again.",
    );
  };

  const uploading = items.filter((i) => !i.key && !i.problem).length;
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

      {owners.length > 1 && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-slate-700">Whose documents</span>
          <Select
            value={ownerId}
            disabled={saving}
            onChange={(e) => setOwnerId(e.target.value)}
            className="sm:w-64"
          >
            {owners.map((m) => (
              <option key={m.id} value={m.id}>
                {m.isYou ? "Yours" : m.name}
              </option>
            ))}
          </Select>
          <span className="text-xs text-slate-500">
            {owner && !owner.isYou
              ? `They count towards ${firstName(owner.name)}'s documents, and are deleted if ${firstName(owner.name)} leaves the trip.`
              : "Upload someone else's, like a passport they sent you, by picking them."}
          </span>
        </label>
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
            : "Only organizers can see and open them."}
          {someProtected &&
            " Sensitive documents, like passports and visas, are only ever shown to organizers."}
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
  const { file, problem, key, progress } = item;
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
            ) : key ? (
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
      {!key && !problem && (
        <ProgressBar value={progress / 100} label={`Uploading ${file.name}`} />
      )}
    </li>
  );
};
