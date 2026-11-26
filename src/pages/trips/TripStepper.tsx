import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = ["Trip details", "Budget & guardrails", "Invite people"];

/** 1-based: 1 and 2 are the trip form, 3 is the invite page. */
export type TripStep = 1 | 2 | 3;

/** Where you are in setting up a trip. */
export const TripStepper = ({ current }: { current: TripStep }) => (
  <ol
    aria-label="Steps"
    className="flex flex-wrap items-center gap-x-4 gap-y-2"
  >
    {STEPS.map((label, index) => {
      const step = index + 1;
      const done = step < current;
      const reached = step <= current;
      return (
        <li
          key={label}
          aria-current={step === current ? "step" : undefined}
          className={cn(
            "flex items-center gap-3",
            step < STEPS.length && "sm:flex-1",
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
          {step < STEPS.length && (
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
