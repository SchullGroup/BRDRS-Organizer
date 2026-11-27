/** Fields shared by the create-trip form and a trip's settings. */
import { useRef, useState, type DragEvent } from "react";
import { Plus, X } from "lucide-react";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { COVER_TYPES } from "@/lib/schemas/trip";
import { cn } from "@/lib/utils";

const DEFAULT_CITIES = ["Lagos", "Accra", "Abuja", "Caribbean"];

export const DestinationPicker = ({
  value,
  error,
  onChange,
}: {
  value: string;
  error?: string;
  onChange: (city: string) => void;
}) => {
  const [cities, setCities] = useState(
    !value || DEFAULT_CITIES.includes(value)
      ? DEFAULT_CITIES
      : [...DEFAULT_CITIES, value],
  );
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const addCity = () => {
    const city = draft.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!city) return setAdding(false);
    const existing = cities.find((c) => c.toLowerCase() === city.toLowerCase());
    if (!existing) setCities([...cities, city]);
    onChange(existing ?? city);
    setDraft("");
    setAdding(false);
  };

  return (
    <Field group label="Destination" error={error}>
      {() => (
        <div className="flex flex-wrap gap-2">
          {cities.map((city, index) => (
            <Chip
              key={city}
              data-field={index === 0 ? "destination" : undefined}
              selected={value === city}
              onClick={() => onChange(city)}
            >
              {city}
            </Chip>
          ))}
          {adding ? (
            <div className="flex items-center gap-1">
              <input
                autoFocus
                aria-label="City name"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCity();
                  } else if (e.key === "Escape") {
                    setAdding(false);
                  }
                }}
                placeholder="City"
                className={cn(inputClass, "h-9 w-36 text-sm")}
              />
              <Button type="button" size="sm" onClick={addCity}>
                Add
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setAdding(false)}
              >
                <X className="size-4" />
                <span className="sr-only">Cancel</span>
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-3.5 text-sm text-slate-700 hover:border-slate-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="size-3.5" /> Add city
            </button>
          )}
        </div>
      )}
    </Field>
  );
};

export const CoverUpload = ({
  file,
  preview,
  error,
  disabled,
  onChange,
}: {
  file: File | null;
  preview: string | null;
  error?: string;
  /** Buttons are also disabled by a disabled fieldset; this stops drops. */
  disabled?: boolean;
  onChange: (file: File | null) => void;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files[0];
    if (dropped) onChange(dropped);
  };

  return (
    <Field group label="Cover image" error={error}>
      {(control) => (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "relative flex min-h-24 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-dashed p-4 text-center transition-colors",
            dragging ? "border-blue-500 bg-blue-50" : "border-slate-200",
            control["aria-invalid"] && "border-red-500",
          )}
        >
          {preview && (
            <img
              src={preview}
              alt=""
              className="absolute inset-0 size-full object-cover opacity-30"
            />
          )}
          <input
            ref={inputRef}
            type="file"
            accept={COVER_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              onChange(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            data-field="coverImage"
            aria-describedby={control["aria-describedby"]}
            onClick={() => inputRef.current?.click()}
            className="relative cursor-pointer rounded text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {file || preview ? "Replace image" : "Click to upload"}
          </button>
          <p className="relative text-xs text-slate-500">
            {file ? file.name : "PNG or JPG, up to 5MB"}
          </p>
          {(file || preview) && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="relative cursor-pointer text-xs text-slate-600 underline-offset-2 hover:underline"
            >
              Remove
            </button>
          )}
        </div>
      )}
    </Field>
  );
};
