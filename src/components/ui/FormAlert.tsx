/** A request failure, read out as soon as it appears. */
export const FormAlert = ({ message }: { message: string }) =>
  message ? (
    <p
      role="alert"
      className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
    >
      {message}
    </p>
  ) : null;
