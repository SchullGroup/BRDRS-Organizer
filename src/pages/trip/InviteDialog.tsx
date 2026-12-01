import { Plus, UserPlus, X } from "lucide-react";
import { inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FieldError } from "@/components/ui/FieldError";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import { plural } from "@/lib/format";
import {
  inviteSchema,
  MAX_INVITEES,
  type InviteeDraft,
  type InviteFormValues,
} from "@/lib/schemas/members";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { InviteLink } from "./InviteLink";
import { InviteLinkSettings } from "./InviteLinkSettings";

interface InviteDialogProps {
  trip: Trip;
  open: boolean;
  onClose: () => void;
  /** Called with a line saying what happened. */
  onInvited: (notice: string) => void;
}

export const InviteDialog = ({
  trip,
  open,
  onClose,
  onInvited,
}: InviteDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={(next) => !next && onClose()}
    icon={<UserPlus className="size-5" />}
    title="Invite people"
    description="Share your link, or send invites straight to people"
  >
    <InviteLink trip={trip} label="Invite link" className="mt-5" />
    {/* Mounted only while open, so unsaved changes don't come back. */}
    {open && <InviteLinkSettings trip={trip} className="mt-4" />}
    <p className="mt-5 flex items-center gap-3 text-xs uppercase text-slate-400 before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">
      Or invite directly
    </p>
    {/* Mounted only while open, so the form starts fresh each time. */}
    {open && (
      <InviteForm
        trip={trip}
        onInvited={onInvited}
        onDone={onClose}
        onCancel={onClose}
      />
    )}
  </Dialog>
);

const blankRow = (): InviteeDraft => ({
  id: crypto.randomUUID(),
  name: "",
  contact: "",
});

/** Rows of names with an email or phone number each; in the dialog or a page. */
export const InviteForm = ({
  trip,
  onInvited,
  onDone,
  onCancel,
}: {
  trip: Trip;
  onInvited: (notice: string) => void;
  /** Called once they're invited. */
  onDone: () => void;
  /** Shows a Cancel button. */
  onCancel?: () => void;
}) => {
  const { inviteMembers } = useTrips();
  const { pending, error, run } = useAction();
  const { values, errors, setValue, validate } = useZodForm<InviteFormValues>({
    invitees: [blankRow()],
  });
  const rows = values.invitees;
  // Anything typed without an @ goes in as a phone number.
  const hasPhones = rows.some(
    (r) => r.contact.trim() && !r.contact.includes("@"),
  );

  const setRow = (id: string, patch: Partial<InviteeDraft>) =>
    setValue(
      "invitees",
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );

  const submit = async () => {
    const invitees = validate(inviteSchema(trip));
    if (!invitees) return;
    const done = await run(async () => {
      const { invited, skippedDuplicates } = await inviteMembers(
        trip.id,
        invitees,
      );
      const parts = [`Invited ${plural(invited, "person", "people")}`];
      if (skippedDuplicates) {
        parts.push(`${skippedDuplicates} already on the trip`);
      }
      onInvited(parts.join(" · "));
    }, "We couldn't send the invites. Try again.");
    if (done) onDone();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-5 flex flex-col gap-4"
    >
      <FormAlert message={error} />

      <ul className="flex flex-col gap-3">
        {rows.map((row, index) => (
          <li key={row.id} className="flex items-center gap-2">
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <input
                data-field={index === 0 ? "invitees" : undefined}
                aria-label={`Name of person ${index + 1}`}
                aria-describedby={errors.invitees ? "invite-error" : undefined}
                value={row.name}
                maxLength={100}
                onChange={(e) => setRow(row.id, { name: e.target.value })}
                placeholder="Full name"
                autoComplete="off"
                className={inputClass}
              />
              <input
                type="text"
                aria-label={`Email or phone number of person ${index + 1}`}
                aria-describedby={errors.invitees ? "invite-error" : undefined}
                value={row.contact}
                maxLength={254}
                onChange={(e) => setRow(row.id, { contact: e.target.value })}
                placeholder="Email or phone number"
                autoComplete="off"
                className={inputClass}
              />
            </div>
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setValue(
                    "invitees",
                    rows.filter((r) => r.id !== row.id),
                  )
                }
                className="shrink-0 cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <X className="size-4" />
                <span className="sr-only">Remove person {index + 1}</span>
              </button>
            )}
          </li>
        ))}
      </ul>

      {errors.invitees && (
        <div id="invite-error">
          <FieldError message={errors.invitees} />
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={rows.length >= MAX_INVITEES}
        onClick={() => setValue("invitees", [...rows, blankRow()])}
      >
        <Plus className="size-3.5" /> Add another person
      </Button>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="mr-auto min-w-0 text-xs text-slate-500">
          {hasPhones
            ? "We can't text people yet, so send people with a phone number the link too."
            : "They get an email with the trip and a link to RSVP."}
        </p>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" isLoading={pending}>
          Send invites
        </Button>
      </div>
    </form>
  );
};
