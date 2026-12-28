import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionCardProps {
  /** For links that go straight to this section. */
  id?: string;
  title?: ReactNode;
  /** A line under the title. */
  note?: ReactNode;
  /** Shown at the right of the title row: a badge or a link. */
  action?: ReactNode;
  /** Lets a table or list run to the card's edges. */
  flush?: boolean;
  children: ReactNode;
  className?: string;
}

export const SectionCard = ({
  id,
  title,
  note,
  action,
  flush,
  children,
  className,
}: SectionCardProps) => {
  const titleId = useId();
  return (
    <section
      id={id}
      aria-labelledby={title ? titleId : undefined}
      className={cn("k-card", flush && "flush", className)}
    >
      {(title || action) && (
        <div className="k-card-head">
          {title && <h2 id={titleId}>{title}</h2>}
          {action}
          {note && <p>{note}</p>}
        </div>
      )}
      {children}
    </section>
  );
};
