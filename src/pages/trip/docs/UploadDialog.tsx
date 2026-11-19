import { useRef } from "react";
import { Upload } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useZodForm } from "@/hooks/useZodForm";
import { pluralDoc, VISIBILITY } from "@/lib/documents";
import { shortName } from "@/lib/format";
import {
  OTHER_DOC,
  uploadSchema,
  type UploadFormValues,
} from "@/lib/schemas/logistics";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";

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
    description="Bookings, tickets, or someone's passport. PDF or image, up to 10 MB."
  >
    <UploadForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const withoutExtension = (filename: string) =>
  filename.replace(/\.[^.]+$/, "").slice(0, 60);

const UploadForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { uploadDocument } = useTrips();
  const fileRef = useRef<HTMLInputElement>(null);
  const you = trip.members.find((m) => m.isYou);
  const { values, errors, setValue, validate } = useZodForm<UploadFormValues>({
    file: null,
    name: "",
    requirement: OTHER_DOC,
    uploadedBy: you?.id ?? trip.members[0]?.id ?? "",
    visibleTo: trip.docSettings.defaultVisibility,
  });
  const required = values.requirement !== OTHER_DOC;
  const owner = trip.members.find((m) => m.id === values.uploadedBy);

  const pickRequirement = (requirement: string) => {
    setValue("requirement", requirement);
    // Suggest a name like "Passport · Sarah M." when it's still untouched.
    const untouched =
      !values.name ||
      (values.file && values.name === withoutExtension(values.file.name));
    if (requirement && owner && untouched) {
      setValue("name", `${requirement} · ${shortName(owner.name)}`);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const data = validate(uploadSchema);
        if (!data) return;
        uploadDocument(trip.id, data);
        onDone();
      }}
      className="mt-5 flex flex-col gap-5"
    >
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
              accept="application/pdf,image/*"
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
        <Field label="What is it">
          {(control) => (
            <Select
              {...control}
              value={values.requirement}
              onChange={(e) => pickRequirement(e.target.value)}
            >
              <option value={OTHER_DOC}>Booking, ticket or other</option>
              {trip.docSettings.required.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Whose is it" error={errors.uploadedBy}>
          {(control) => (
            <Select
              {...control}
              data-field="uploadedBy"
              value={values.uploadedBy}
              onChange={(e) => setValue("uploadedBy", e.target.value)}
            >
              {trip.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.isYou ? `${m.name} (you)` : m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <Field
        label="Visible to"
        hint={
          required
            ? `${pluralDoc(values.requirement)} are encrypted, and only organizers can open them`
            : undefined
        }
      >
        {(control) => (
          <Select
            {...control}
            value={required ? "organizers" : values.visibleTo}
            disabled={required}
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

      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Upload</Button>
      </div>
    </form>
  );
};
