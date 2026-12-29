import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

type Props = { to: string; current?: boolean; children: ReactNode } & Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "href"
>;

/** The kit's link, for React Router. */
export const KitLink = ({ to, current, children, ...rest }: Props) => (
  <Link to={to} aria-current={current ? "page" : undefined} {...rest}>
    {children}
  </Link>
);
