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
  MAX_PHONE_LENGTH,
  normalizePhone,
  type InviteeDraft,
  type InviteFormValues,
} from "@/lib/schemas/members";
import type { InviteBy } from "@/services/trips";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";

interface InviteDialogProps {
  trip: Trip;
  /** Null while it's closed. */
  by: InviteBy | null;
  onClose: () => void;
  /** Called with a line saying what happened. */
  onInvited: (notice: string) => void;
}

const INVITE_COPY = {
  email: {
    title: "Invite people",
    description: (trip: Trip) =>
      `They'll get an invite to ${trip.name} and can RSVP from it`,
    field: "Email",
    placeholder: "name@example.com",
    type: "email",
    inputMode: "email",
    submit: "Send invites",
    done: "Invited",
  },
  phone: {
    title: "Add from contacts",
    // The backend can't send texts yet, so nobody hears about it from us.
    description: (trip: Trip) =>
      `They'll be added to ${trip.name}. Send them the invite link so they can RSVP.`,
    field: "Phone number",
    placeholder: "+2348012345678",
    type: "tel",
    inputMode: "tel",
    submit: "Add people",
    done: "Added",
  },
} as const;

export const InviteDialog = ({
  trip,
  by,
  onClose,
  onInvited,
}: InviteDialogProps) => {
  const copy = INVITE_COPY[by ?? "email"];
  return (
    <Dialog
      open={by !== null}
      onOpenChange={(open) => !open && onClose()}
      title={copy.title}
      description={copy.description(trip)}
    >
      {/* Mounted only while open, so the form starts fresh each time. */}
      {by && (
        <InviteForm
          key={by}
          trip={trip}
          by={by}
          onInvited={onInvited}
          onDone={onClose}
          onCancel={onClose}
        />
      )}
    </Dialog>
  );
};

const blankRow = (): InviteeDraft => ({
  id: crypto.randomUUID(),
  name: "",
  contact: "",
});

/** Rows of names with an email or phone number each; in the dialog or a page. */
export const InviteForm = ({
  trip,
  by,
  onInvited,
  onDone,
  onCancel,
}: {
  trip: Trip;
  by: InviteBy;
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
  const copy = INVITE_COPY[by];

  const setRow = (id: string, patch: Partial<InviteeDraft>) =>
    setValue(
      "invitees",
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );

  const submit = async () => {
    const invitees = validate(inviteSchema(trip, by));
    if (!invitees) return;
    const done = await run(
      async () => {
        const { invited, skippedDuplicates } = await inviteMembers(
          trip.id,
          invitees,
          by,
        );
        const parts = [`${copy.done} ${plural(invited, "person", "people")}`];
        if (skippedDuplicates) {
          parts.push(`${skippedDuplicates} already on the trip`);
        }
        onInvited(parts.join(" · "));
      },
      by === "phone"
        ? "We couldn't add those people. Try again."
        : "We couldn't send the invites. Try again.",
    );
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
                type={copy.type}
                inputMode={copy.inputMode}
                aria-label={`${copy.field} of person ${index + 1}`}
                aria-describedby={errors.invitees ? "invite-error" : undefined}
                value={row.contact}
                maxLength={by === "phone" ? MAX_PHONE_LENGTH : undefined}
                onChange={(e) =>
                  setRow(row.id, {
                    contact:
                      by === "phone"
                        ? normalizePhone(e.target.value).slice(
                            0,
                            MAX_PHONE_LENGTH,
                          )
                        : e.target.value,
                  })
                }
                placeholder={copy.placeholder}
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
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" isLoading={pending}>
          {copy.submit}
        </Button>
      </div>
    </form>
  );
};
