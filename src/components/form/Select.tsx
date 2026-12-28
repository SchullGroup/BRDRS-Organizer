import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import "../portal.css";

/** A native select in the kit's look. Add `small` for one in a table row. */
export const Select = ({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...props} className={cn("o-input", className)} />
);
