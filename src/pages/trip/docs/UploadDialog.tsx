import { useEffect, useRef, useState, type DragEvent } from "react";
import { FileText, Upload, X } from "lucide-react";
import { Field } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { docLabel, isProtected, OTHER_DOC } from "@/lib/documents";
import {
  firstName,
  formatFileSize,
  plural,
  shortName,
} from "@/components/format";
import {
  fileTypeOf,
  UPLOAD_EXTENSIONS,
  uploadProblem,
} from "@/lib/schemas/logistics";
import { textLinkClass } from "@/components/ui/link-styles";
import { toast } from "@/kit/toast";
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
  { value: "everyone", label: "Everyone" },
  { value: "organizers", label: "Organisers only" },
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
    title="Upload files"
    description="Tickets, booking confirmations and travel documents."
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
  const whose = !owner || owner.isYou ? "Your" : `${firstName(owner.name)}’s`;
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
    { value: OTHER_DOC, label: "Something else" },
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
          problem: e instanceof UploadError ? e.message : "Couldn’t upload it",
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
      setError(`You can upload up to ${MAX_FILES} files at a time.`);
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
      setError("Add at least one file.");
      return;
    }
    if (items.some((i) => i.problem)) {
      setError("Take off the files that didn’t work, or try them again.");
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
      toast(`${plural(saved.length, "file")} uploaded`);
      return;
    }
    saved.forEach((id) => keys.current.delete(id));
    setItems((all) => all.filter((i) => !saved.includes(i.id)));
    setError(
      saved.length
        ? `${plural(saved.length, "file")} uploaded, but ${left} didn’t save. Try again.`
        : "We couldn’t upload the documents. Try again.",
    );
  };

  const uploading = items.filter((i) => !i.key && !i.problem).length;
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-6 flex flex-col gap-6"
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
          "flex flex-col items-center gap-1 rounded-(--r) border-[1.5px] border-dashed px-5 py-8 text-center transition-colors",
          dragging ? "border-(--ink) bg-(--tint)" : "border-(--line-2)",
        )}
      >
        <Upload aria-hidden className="mb-2 size-7 text-(--ink)" />
        <p className="font-semibold">
          <button
            type="button"
            disabled={saving || items.length >= MAX_FILES}
            onClick={() => inputRef.current?.click()}
            className={textLinkClass}
          >
            Choose files
          </button>{" "}
          or drop them here
        </p>
        <p className="o-hint">PDFs, photos or Word files, up to 10 MB each</p>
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
        <ul className="grid grid-cols-1 gap-2.5">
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
        <Field
          label="Whose are they?"
          hint={
            owner && !owner.isYou
              ? `They count towards what ${firstName(owner.name)} has to send, and are deleted if ${firstName(owner.name)} leaves the trip.`
              : "Pick someone else if you’re adding theirs for them."
          }
        >
          {(control) => (
            <Select
              {...control}
              value={ownerId}
              disabled={saving}
              onChange={(e) => setOwnerId(e.target.value)}
            >
              {owners.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.isYou ? "Mine" : m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      <div className="flex flex-col gap-2">
        <p aria-hidden className="o-label">
          Who can see them?
        </p>
        <SegmentedTabs
          label="Who can see them?"
          options={VISIBILITY_OPTIONS}
          value={visibleTo}
          onChange={setVisibleTo}
          className="self-start"
        />
        <p className="o-hint">
          {visibleTo === "everyone"
            ? "Everyone on the trip can open them."
            : "Only organisers can see and open them."}
          {someProtected &&
            " Passports, visas and anything else you’ve marked are only ever shown to organisers."}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <p aria-live="polite" className="o-hint empty:hidden">
          {uploading > 0 && `${uploading} of ${items.length} still uploading`}
        </p>
        <div className="o-foot">
          <Button type="submit" isLoading={saving}>
            {items.length > 1 ? `Upload ${items.length} files` : "Upload"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={onDone}
          >
            Cancel
          </Button>
        </div>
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
        "flex flex-col gap-3 rounded-(--r) p-4",
        problem ? "bg-(--bad-bg)" : "bg-(--raise)",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 sm:flex-nowrap">
        <FileText aria-hidden className="size-6 shrink-0 text-(--soft)" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{file.name}</span>
          <span className="block text-[14px] text-(--soft)">
            {problem ? (
              <span className="text-(--bad)">{problem}</span>
            ) : key ? (
              formatFileSize(file.size)
            ) : (
              `Uploading, ${Math.round(progress)}%`
            )}
            {canRetry && !disabled && (
              <>
                {". "}
                <button
                  type="button"
                  onClick={onRetry}
                  className={textLinkClass}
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
            className="small bg-(--surface) max-sm:order-1 sm:w-48"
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
          className="o-icon shrink-0"
        >
          <X aria-hidden />
        </button>
      </div>
      {!key && !problem && (
        <ProgressBar value={progress / 100} label={`Uploading ${file.name}`} />
      )}
    </li>
  );
};
