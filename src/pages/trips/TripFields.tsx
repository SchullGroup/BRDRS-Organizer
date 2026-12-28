/** Fields shared by the create-trip form and a trip's settings. */
import { useRef, useState, type DragEvent } from "react";
import { ImagePlus, Plus, X } from "lucide-react";
import { Chip, Field } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { textLinkClass } from "@/components/ui/link-styles";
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
    <Field group label="Where to?" error={error}>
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
            <div className="flex items-center gap-2">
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
                placeholder="City or country"
                className="o-input small w-44"
              />
              <Button type="button" size="sm" onClick={addCity}>
                Add
              </Button>
              <button
                type="button"
                className="o-icon"
                onClick={() => setAdding(false)}
              >
                <X aria-hidden />
                <span className="sr-only">Cancel</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="k-pill inline-flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus aria-hidden className="size-4" /> Somewhere else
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
    <Field group label="Cover photo (optional)" error={error}>
      {(control) => (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "relative flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-(--r) p-5 text-center transition-colors",
            preview
              ? "isolate min-h-52 justify-end text-white"
              : "min-h-36 border-[1.5px] border-dashed border-(--line-2)",
            dragging && "border-(--ink) bg-(--tint)",
            control["aria-invalid"] && "border-(--bad)",
          )}
        >
          {preview && (
            <>
              <img
                src={preview}
                alt=""
                className="absolute inset-0 -z-10 size-full object-cover"
              />
              <span
                aria-hidden
                className="absolute inset-0 -z-10 bg-linear-to-t from-black/80 to-black/5"
              />
            </>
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
          {!preview && (
            <ImagePlus aria-hidden className="mb-1 size-7 text-(--ink)" />
          )}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              data-field="coverImage"
              aria-describedby={control["aria-describedby"]}
              onClick={() => inputRef.current?.click()}
              className={
                preview ? "k-btn white sm" : cn(textLinkClass, "text-base")
              }
            >
              {file || preview ? "Swap the photo" : "Choose a photo"}
            </button>
            {(file || preview) && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className={
                  preview ? "k-btn sm bg-black/60 text-white" : "k-btn ghost sm"
                }
              >
                Take it off
              </button>
            )}
          </div>
          <p
            className={cn(
              "text-[14px]",
              preview ? "text-white/90" : "text-(--soft)",
            )}
          >
            {file ? file.name : preview ? null : "PNG or JPG, up to 5 MB"}
          </p>
        </div>
      )}
    </Field>
  );
};
