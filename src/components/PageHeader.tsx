import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description: ReactNode;
  actions?: ReactNode;
}

export const PageHeader = ({
  title,
  description,
  actions,
}: PageHeaderProps) => (
  <div className="k-head">
    <div className="min-w-0">
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
    {actions && <div className="k-acts o-acts">{actions}</div>}
  </div>
);
