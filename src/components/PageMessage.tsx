import type { ReactNode } from "react";
import { Loader2, type LucideIcon } from "lucide-react";

interface PageMessageProps {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
}

/** Takes the place of a page that can't be shown. */
export const PageMessage = ({
  icon: Icon,
  title,
  text,
  action,
}: PageMessageProps) => (
  <div className="flex flex-col items-center gap-3 py-24 text-center">
    <span className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
      <Icon className="size-5" />
    </span>
    <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
    <p className="max-w-sm text-sm text-pretty text-slate-500">{text}</p>
    {action}
  </div>
);

export const PageLoading = ({ label }: { label: string }) => (
  <div
    role="status"
    className="flex items-center justify-center gap-2.5 py-24 text-sm text-slate-500"
  >
    <Loader2 aria-hidden className="size-5 animate-spin" />
    {label}
  </div>
);
