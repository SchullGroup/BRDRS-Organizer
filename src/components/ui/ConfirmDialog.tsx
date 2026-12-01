import type { ReactNode } from "react";
import { useAction } from "@/hooks/useAction";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { FormAlert } from "./FormAlert";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  /** What the confirm button says, like "Remove". */
  confirmLabel: string;
  cancelLabel?: string;
  /** Closes the dialog once it resolves; a failure is shown in it. */
  onConfirm: () => Promise<unknown>;
  /** Shown when the failure has no message written for people. */
  errorMessage: string;
}

/** Asks before something that can't be undone, like deleting. */
export const ConfirmDialog = ({
  open,
  onOpenChange,
  title,
  description,
  ...body
}: ConfirmDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    title={title}
    description={description}
    className="max-w-md"
  >
    {/* Mounted only while open, so an earlier failure isn't shown again. */}
    <ConfirmBody {...body} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const ConfirmBody = ({
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  errorMessage,
  onDone,
}: Pick<
  ConfirmDialogProps,
  "confirmLabel" | "cancelLabel" | "onConfirm" | "errorMessage"
> & { onDone: () => void }) => {
  const { pending, error, run } = useAction();
  return (
    <div className="mt-5 flex flex-col gap-5">
      <FormAlert message={error} />
      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={onDone}>
          {cancelLabel}
        </Button>
        <Button
          variant="destructive"
          isLoading={pending}
          onClick={async () => {
            if (await run(onConfirm, errorMessage)) onDone();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
};
