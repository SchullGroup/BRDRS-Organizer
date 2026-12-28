import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

interface AvatarProps {
  name: string;
  className?: string;
}

export const Avatar = ({ name, className }: AvatarProps) => (
  <span aria-hidden className={cn("k-avatar size-10 text-[14px]", className)}>
    {initials(name)}
  </span>
);
