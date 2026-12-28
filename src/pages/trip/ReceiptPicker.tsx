import { useId, useRef } from "react";
import { FileText, Upload, X } from "lucide-react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { formatFileSize } from "@/components/format";
import { RECEIPT_ACCEPT } from "@/lib/schemas/money";
import { cn } from "@/lib/utils";

interface ReceiptPickerProps {
  file: File | null;
  onChange: (file: File | null) => void;
  error?: string;
  /** While saving: the file can't be changed. */
  disabled?: boolean;
  /** 0–100 while it uploads. */
  progress?: number;
  label?: string;
}

/** An optional receipt: a dashed box to pick one, then the file chosen. */
export const ReceiptPicker = ({
  file,
  onChange,
  error,
  disabled,
  progress,
  label = "Add the receipt (optional)",
}: ReceiptPickerProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const hintId = `${id}-hint`;
  const uploading =
    disabled && !!file && progress !== undefined && progress < 100;

  const input = (
    <input
      ref={inputRef}
      id={id}
      type="file"
      accept={RECEIPT_ACCEPT}
      className="sr-only"
      tabIndex={-1}
      onChange={(e) => onChange(e.target.files?.[0] ?? null)}
    />
  );

  if (file) {
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-3 rounded-(--r) bg-(--raise) p-4">
          <div className="flex items-center gap-3">
            <FileText aria-hidden className="size-6 shrink-0 text-(--soft)" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{file.name}</span>
              <span className="block text-[14px] text-(--soft)">
                {uploading
                  ? `Uploading, ${Math.round(progress)}%`
                  : formatFileSize(file.size)}
              </span>
            </span>
            {!disabled && (
              <button
                type="button"
                data-field="receipt"
                aria-label={`Remove ${file.name}`}
                onClick={() => {
                  onChange(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
                className="o-icon -my-1 -mr-1.5"
              >
                <X aria-hidden />
              </button>
            )}
          </div>
          {uploading && (
            <ProgressBar value={progress / 100} label="Uploading the receipt" />
          )}
        </div>
        {error && (
          <p role="alert" className="o-err">
            {error}
          </p>
        )}
        {input}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        data-field="receipt"
        disabled={disabled}
        aria-describedby={hintId}
        aria-invalid={error ? true : undefined}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer items-center gap-4 rounded-(--r) border-[1.5px] border-dashed px-5 py-4 text-left transition-colors hover:bg-(--raise) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink) disabled:cursor-not-allowed disabled:opacity-50",
          error ? "border-(--bad)" : "border-(--line-2)",
        )}
      >
        <Upload aria-hidden className="size-5.5 shrink-0 text-(--ink)" />
        <span className="min-w-0">
          <span className="block font-semibold">{label}</span>
          <span id={hintId} className="o-hint block">
            A photo or PDF, up to 10 MB. Only people on the trip can open it.
          </span>
        </span>
      </button>
      {error && (
        <p role="alert" className="o-err">
          {error}
        </p>
      )}
      {input}
    </div>
  );
};
