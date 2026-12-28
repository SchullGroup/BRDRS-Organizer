import type { ReactNode } from "react";
import { Stats, type Tone } from "@/kit/kit";
import "../portal.css";

export type StatHintTone = "muted" | "positive" | "warning" | "danger";

const tones: Record<StatHintTone, Tone> = {
  muted: "plain",
  positive: "good",
  warning: "warn",
  danger: "bad",
};

export interface Stat {
  label: string;
  value: ReactNode;
  hint?: string;
  hintTone?: StatHintTone;
}

/** Headline numbers in one card. */
export const StatGroup = ({ stats }: { stats: Stat[] }) => (
  <div className="o-stats">
    <Stats
      items={stats.map((stat) => ({
        label: stat.label,
        value: stat.value,
        note: stat.hint,
        tone: tones[stat.hintTone ?? "muted"],
      }))}
    />
  </div>
);
