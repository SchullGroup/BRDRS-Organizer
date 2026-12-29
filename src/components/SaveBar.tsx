import { Button } from "@/components/ui/Button";
import "./portal.css";

/** Stays in view at the bottom of a page while it has changes to save. */
export const SaveBar = ({
  show,
  form,
  onSave,
  pending = false,
  onUndo,
  children = "You have changes to save",
}: {
  show: boolean;
  /** The id of the form it saves, or what to do instead. */
  form?: string;
  onSave?: () => void;
  pending?: boolean;
  onUndo: () => void;
  children?: string;
}) =>
  show ? (
    <div role="status" className="o-save">
      <b>{children}</b>
      <Button type="button" variant="ghost" disabled={pending} onClick={onUndo}>
        Undo them
      </Button>
      <Button
        type={form ? "submit" : "button"}
        form={form}
        onClick={onSave}
        isLoading={pending}
      >
        Save changes
      </Button>
    </div>
  ) : null;
