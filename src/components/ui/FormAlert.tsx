import { CircleAlert } from "lucide-react";

/** A request failure, read out as soon as it appears. */
export const FormAlert = ({ message }: { message: string }) =>
  message ? (
    <p
      role="alert"
      className="flex items-start gap-3 rounded-(--r) bg-(--bad-bg) px-4.5 py-3.5 text-[15px] leading-normal font-semibold text-(--bad)"
    >
      <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span className="min-w-0">{message}</span>
    </p>
  ) : null;
