import React from "react";

/** The red message under a field, for controls that don't render their own. */
export const FieldError: React.FC<{ message?: string; className?: string }> = ({
  message,
  className,
}) =>
  message ? (
    <p role="alert" className={`text-xs text-red-500 ${className ?? ""}`}>
      {message}
    </p>
  ) : null;
