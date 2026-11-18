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
  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
    <div className="min-w-0">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        {title}
      </h1>
      <p className="mt-0.5 text-sm text-slate-500">{description}</p>
    </div>
    {actions && (
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        {actions}
      </div>
    )}
  </div>
);
