import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** The kit's link, for React Router. */
export const KitLink = ({
  to,
  className,
  current,
  children,
}: {
  to: string;
  className?: string;
  current?: boolean;
  children: ReactNode;
}) => (
  <Link
    to={to}
    className={className}
    aria-current={current ? "page" : undefined}
  >
    {children}
  </Link>
);
