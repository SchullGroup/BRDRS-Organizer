import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionCardProps {
  /** For links that go straight to this section. */
  id?: string;
  title?: ReactNode;
  /** Shown at the right of the title row: a badge or a link. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export const SectionCard = ({
  id,
  title,
  action,
  children,
  className,
}: SectionCardProps) => {
  const titleId = useId();
  return (
    <section
      id={id}
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        "rounded-xl border border-slate-200 bg-white p-4 sm:p-5",
        className,
      )}
    >
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && (
            <h2 id={titleId} className="font-semibold text-slate-900">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
};
