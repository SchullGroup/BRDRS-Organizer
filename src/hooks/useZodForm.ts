import { useState } from "react";
import type { z } from "zod";

export type FieldErrors<V> = Partial<Record<keyof V, string>>;

/**
 * Form state checked against a Zod schema. Errors appear on submit and clear
 * as soon as the field is edited.
 */
export function useZodForm<V extends object>(initial: V) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors<V>>({});

  const setValue = <K extends keyof V>(key: K, value: V[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  /** Returns the parsed values, or null after showing the errors. */
  const validate = <O>(schema: z.ZodType<O, unknown>): O | null => {
    const result = schema.safeParse(values);
    if (result.success) {
      setErrors({});
      return result.data;
    }
    const next: FieldErrors<V> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof V | undefined;
      if (key !== undefined && !next[key]) next[key] = issue.message;
    }
    setErrors(next);
    focusFirstError(Object.keys(next));
    return null;
  };

  /**
   * Checks only `keys`, for one step of a longer form: shows their errors
   * and resolves to whether they're all right. Other fields are left alone.
   */
  const check = (schema: z.ZodType<unknown, unknown>, keys: (keyof V)[]) => {
    const result = schema.safeParse(values);
    const next: FieldErrors<V> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof V | undefined;
        if (key !== undefined && keys.includes(key) && !next[key]) {
          next[key] = issue.message;
        }
      }
    }
    setErrors(next);
    focusFirstError(Object.keys(next));
    return !Object.keys(next).length;
  };

  return { values, errors, setValue, setValues, validate, check };
}

/** Moves focus to the first field, in page order, that has an error. */
function focusFirstError(keys: string[]) {
  requestAnimationFrame(() => {
    const fields = keys
      .map((key) =>
        document.querySelector<HTMLElement>(`[data-field="${key}"]`),
      )
      .filter((el): el is HTMLElement => !!el)
      .sort((a, b) =>
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
      );
    fields[0]?.focus({ preventScroll: true });
    fields[0]?.scrollIntoView({ block: "center" });
  });
}
