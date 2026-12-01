import { cn } from "@/lib/utils";

export type ProgressTone = "green" | "blue" | "red" | "amber";

const tones: Record<ProgressTone, string> = {
  green: "bg-green-500",
  blue: "bg-blue-500",
  red: "bg-red-500",
  amber: "bg-amber-500",
};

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
      className={cn(
        "h-1 w-full overflow-hidden rounded-full bg-slate-100",
        className,
      )}
    >
      <div
        className={cn("h-full rounded-full", tones[tone])}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
};
