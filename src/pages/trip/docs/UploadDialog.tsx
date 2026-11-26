import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  docLabel,
  isProtected,
  OTHER_DOC,
  pluralDoc,
  VISIBILITY,
} from "@/lib/documents";
import { shortName } from "@/lib/format";
import {
  fileTypeOf,
  UPLOAD_EXTENSIONS,
  uploadSchema,
  type UploadFormValues,
} from "@/lib/schemas/logistics";
import { cn } from "@/lib/utils";
import { uploadFile } from "@/services/upload";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";

/** Folder for documents on the shared bucket. */
const DOCUMENT_FOLDER = "groupTripDocuments";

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
    title="Upload a document"
    description="Bookings, tickets and the like. PDF, image or Word, up to 10 MB."
  >
    <UploadForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const withoutExtension = (filename: string) =>
  filename.replace(/\.[^.]+$/, "").slice(0, 60);

const UploadForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { addDocument } = useTrips();
  const { pending, error, run } = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  /** The upload under way; closing the dialog stops it. */
  const upload = useRef<AbortController | null>(null);
  /** The file already uploaded, so trying again doesn't send it twice. */
  const uploaded = useRef<{ file: File; url: string } | null>(null);
  const [progress, setProgress] = useState(0);
  const you = trip.members.find((m) => m.isYou);
  const { values, errors, setValue, validate } = useZodForm<UploadFormValues>({
    file: null,
    name: "",
    docType: OTHER_DOC,
    visibleTo: trip.docSettings.defaultVisibility,
  });
  const { required } = trip.docSettings;
  const unavailable = required.filter(isProtected);

  useEffect(() => () => upload.current?.abort(), []);

  const pickType = (docType: string) => {
    setValue("docType", docType);
    // Suggest a name like "Yellow fever card · Sarah M." until it's changed.
    const untouched =
      !values.name ||
      (values.file && values.name === withoutExtension(values.file.name));
    if (docType !== OTHER_DOC && you && untouched) {
      setValue("name", `${docLabel(docType)} · ${shortName(you.name)}`);
    }
  };

  const uploadedUrl = async (file: File) => {
    if (uploaded.current?.file !== file) {
      upload.current = new AbortController();
      const result = await uploadFile(file, {
        folder: DOCUMENT_FOLDER,
        randomName: true,
        onProgress: setProgress,
        signal: upload.current.signal,
      });
      if (result.visibility !== "public") throw new Error("No link to save");
      uploaded.current = { file, url: result.url };
    }
    return uploaded.current.url;
  };

  const submit = async () => {
    const data = validate(uploadSchema);
    if (!data) return;
    setProgress(0);
    const done = await run(
      async () =>
        addDocument(trip.id, {
          name: data.name,
          fileType: fileTypeOf(data.file),
          url: await uploadedUrl(data.file),
          docType: data.docType,
          visibleTo: data.visibleTo,
        }),
      "We couldn't upload the document. Try again.",
    );
    if (done) onDone();
  };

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

      <Field label="File" error={errors.file}>
        {(control) => (
          <div
            className={cn(
              "flex items-center gap-3 rounded-lg border border-dashed p-3",
              errors.file ? "border-red-500" : "border-slate-300",
            )}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-field="file"
              disabled={pending}
              aria-describedby={control["aria-describedby"]}
              onClick={() => fileRef.current?.click()}
            >
              Choose file
            </Button>
            <span className="min-w-0 truncate text-sm text-slate-600">
              {values.file?.name ?? "No file chosen"}
            </span>
            <input
              ref={fileRef}
              id={control.id}
              type="file"
              accept={UPLOAD_EXTENSIONS.join(",")}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setValue("file", file);
                if (file && !values.name) {
                  setValue("name", withoutExtension(file.name));
                }
              }}
            />
          </div>
        )}
      </Field>

      <Field label="Name" error={errors.name}>
        {(control) => (
          <input
            {...control}
            data-field="name"
            maxLength={60}
            placeholder="Eko Hotels confirmation"
            value={values.name}
            onChange={(e) => setValue("name", e.target.value)}
            className={inputClass}
          />
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="What is it"
          hint={
            unavailable.length
              ? `${unavailable.map((t) => pluralDoc(docLabel(t))).join(" and ")} can't be uploaded here yet`
              : undefined
          }
        >
          {(control) => (
            <Select
              {...control}
              value={values.docType}
              onChange={(e) => pickType(e.target.value)}
            >
              <option value={OTHER_DOC}>Booking, ticket or other</option>
              {required.map((docType) => (
                <option
                  key={docType}
                  value={docType}
                  disabled={isProtected(docType)}
                >
                  Your {docLabel(docType).toLowerCase()}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Visible to">
          {(control) => (
            <Select
              {...control}
              value={values.visibleTo}
              onChange={(e) =>
                setValue(
                  "visibleTo",
                  e.target.value as UploadFormValues["visibleTo"],
                )
              }
            >
              {VISIBILITY.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.value === "organizers" ? "Organizers only" : v.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      {pending && <ProgressBar value={progress / 100} label="Uploading" />}

      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" isLoading={pending}>
          Upload
        </Button>
      </div>
    </form>
  );
};
