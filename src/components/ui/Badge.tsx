import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone =
  "neutral" | "info" | "success" | "warning" | "danger" | "violet";

const tones: Record<BadgeTone, string> = {
  neutral: "plain",
  info: "info",
  success: "good",
  warning: "warn",
  danger: "bad",
  violet: "info",
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export const Badge = ({
  tone = "neutral",
  className,
  ...props
}: BadgeProps) => (
  <span
    data-tone={tones[tone]}
    className={cn("k-status", className)}
    {...props}
  />
);
