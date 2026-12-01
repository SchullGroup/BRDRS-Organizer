import { useId, useRef } from "react";
import { FileText, Upload, X } from "lucide-react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { formatFileSize } from "@/lib/format";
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
}

/** An optional receipt: a dashed box to pick one, then the file chosen. */
export const ReceiptPicker = ({
  file,
  onChange,
  error,
  disabled,
  progress,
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
        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3">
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
              <span className="block text-xs text-slate-500">
                {formatFileSize(file.size)}
                {uploading && ` · Uploading ${Math.round(progress)}%`}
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
                className="cursor-pointer rounded p-1 text-slate-400 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          {uploading && (
            <ProgressBar value={progress / 100} label="Uploading the receipt" />
          )}
        </div>
        {error && (
          <p role="alert" className="text-xs text-red-600">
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
          "flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-3 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50",
          error ? "border-red-500" : "border-slate-300",
        )}
      >
        <Upload aria-hidden className="size-4 shrink-0 text-blue-600" />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-blue-600">
            Add receipt
          </span>
          <span id={hintId} className="block text-xs text-slate-500">
            Photo or PDF, up to 10 MB. Only people on the trip can open it.
          </span>
        </span>
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      {input}
    </div>
  );
};
