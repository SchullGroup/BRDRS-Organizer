import { Plus, X } from "lucide-react";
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

interface InviteDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with a line saying what happened. */
  onInvited: (notice: string) => void;
}

export const InviteDialog = ({
  trip,
  open,
  onOpenChange,
  onInvited,
}: InviteDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    title="Invite people"
    description={`They'll get an invite to ${trip.name} and can RSVP from it`}
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <InviteForm
      trip={trip}
      onInvited={onInvited}
      onDone={() => onOpenChange(false)}
    />
  </Dialog>
);

const blankRow = (): InviteeDraft => ({
  id: crypto.randomUUID(),
  name: "",
  email: "",
});

const InviteForm = ({
  trip,
  onInvited,
  onDone,
}: {
  trip: Trip;
  onInvited: (notice: string) => void;
  onDone: () => void;
}) => {
  const { inviteMembers } = useTrips();
  const { pending, error, run } = useAction();
  const { values, errors, setValue, validate } = useZodForm<InviteFormValues>({
    invitees: [blankRow()],
  });
  const rows = values.invitees;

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
                type="email"
                aria-label={`Email of person ${index + 1}`}
                aria-describedby={errors.invitees ? "invite-error" : undefined}
                value={row.email}
                onChange={(e) => setRow(row.id, { email: e.target.value })}
                placeholder="name@example.com"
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

      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" isLoading={pending}>
          Send invites
        </Button>
      </div>
    </form>
  );
};
