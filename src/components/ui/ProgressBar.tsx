import { cn } from "@/lib/utils";

export type ProgressTone = "green" | "blue" | "red" | "amber";

interface ProgressBarProps {
  /** 0 to 1; values outside are clamped. */
  value: number;
  tone?: ProgressTone;
  label: string;
  className?: string;
}

export const ProgressBar = ({
  value,
  tone = "blue",
  label,
  className,
}: ProgressBarProps) => {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn("o-bar", className)}
    >
      <i data-tone={tone} style={{ width: `${percent}%` }} />
    </div>
  );
};
