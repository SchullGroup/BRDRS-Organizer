import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const palette = [
  "bg-blue-500",
  "bg-orange-400",
  "bg-violet-600",
  "bg-pink-500",
  "bg-green-500",
  "bg-slate-500",
  "bg-teal-500",
];

function colorFor(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}

interface AvatarProps {
  name: string;
  /** Show only the first initial, as the member table does. */
  single?: boolean;
  className?: string;
}

export const Avatar = ({ name, single, className }: AvatarProps) => (
  <span
    aria-hidden
    className={cn(
      "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white",
      colorFor(name),
      className,
    )}
  >
    {single ? initials(name).charAt(0) : initials(name)}
  </span>
);
