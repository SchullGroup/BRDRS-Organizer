import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StatHintTone = "muted" | "positive" | "warning" | "danger";

const hintTones: Record<StatHintTone, string> = {
  muted: "text-slate-500",
  positive: "text-green-600",
  warning: "text-orange-600",
  danger: "text-red-600",
};

export interface Stat {
  label: string;
  value: ReactNode;
  hint?: string;
  hintTone?: StatHintTone;
}

/** Headline numbers in a tray. */
export const StatGroup = ({ stats }: { stats: Stat[] }) => (
  <dl className="grid grid-cols-1 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5 sm:grid-cols-2 xl:grid-cols-4">
    {stats.map((stat) => (
      <div
        key={stat.label}
        className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3.5"
      >
        <dt className="text-sm text-slate-500">{stat.label}</dt>
        <dd className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="text-2xl font-semibold tabular-nums text-slate-900">
            {stat.value}
          </span>
          {stat.hint && (
            <span
              className={cn("text-sm", hintTones[stat.hintTone ?? "muted"])}
            >
              {stat.hint}
            </span>
          )}
        </dd>
      </div>
    ))}
  </dl>
);
