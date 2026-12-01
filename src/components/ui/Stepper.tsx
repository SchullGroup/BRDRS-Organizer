import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Where you are in a few numbered steps. `current` is 1-based. */
export const Stepper = ({
  steps,
  current,
  className,
}: {
  steps: readonly string[];
  current: number;
  className?: string;
}) => (
  <ol
    aria-label="Steps"
    className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", className)}
  >
    {steps.map((label, index) => {
      const step = index + 1;
      const done = step < current;
      const reached = step <= current;
      return (
        <li
          key={label}
          aria-current={step === current ? "step" : undefined}
          className={cn(
            "flex items-center gap-3",
            step < steps.length && "sm:flex-1",
          )}
        >
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
              reached
                ? "bg-blue-500 text-white"
                : "border border-slate-300 text-slate-500",
            )}
          >
            {done ? <Check aria-hidden className="size-4" /> : step}
          </span>
          <span
            className={cn(
              "whitespace-nowrap text-sm",
              reached ? "text-slate-900" : "text-slate-500",
            )}
          >
            {label}
            {done && <span className="sr-only"> (done)</span>}
          </span>
          {step < steps.length && (
            <span
              aria-hidden
              className={cn(
                "hidden h-0.5 flex-1 rounded-full sm:block",
                done ? "bg-blue-500" : "bg-slate-200",
              )}
            />
          )}
        </li>
      );
    })}
  </ol>
);
