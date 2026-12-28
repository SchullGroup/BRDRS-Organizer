import React from "react";

/** The message under a field, for controls that don't render their own. */
export const FieldError: React.FC<{ message?: string; className?: string }> = ({
  message,
  className,
}) =>
  message ? (
    <p role="alert" className={`o-err ${className ?? ""}`}>
      {message}
    </p>
  ) : null;
