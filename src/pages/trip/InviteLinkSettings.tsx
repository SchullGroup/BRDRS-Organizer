import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import {
  formatWeekdayDate,
  startOfToday,
  toISODate,
} from "@/components/format";
import { cn } from "@/lib/utils";
import { toast } from "@/kit/toast";
import { useTrips } from "@/stores/trips-context";
import type { InviteExpiry, Trip } from "@/types/trip";

type Kind = InviteExpiry["kind"];

const sameExpiry = (a: InviteExpiry, b: InviteExpiry) =>
  a.kind === b.kind &&
  (a.kind !== "date" || (b.kind === "date" && a.day === b.day));

/** A week from today, or the trip's start if that's sooner. */
function suggestedDay(trip: Trip) {
  const inAWeek = startOfToday();
  inAWeek.setDate(inAWeek.getDate() + 7);
  const day = toISODate(inAWeek);
  const start = trip.startDate;
  return start && start < day && start >= toISODate(startOfToday())
    ? start
    : day;
}

/** "Link stops working" and "Reset link", under the invite link. */
export const InviteLinkSettings = ({
  trip,
  className,
}: {
  trip: Trip;
  className?: string;
}) => {
  const { setInviteExpiry, resetInviteLink } = useTrips();
  const { pending, error, run } = useAction();
  const [draft, setDraft] = useState<InviteExpiry>(trip.inviteExpiry);
  const [dayError, setDayError] = useState("");
  const [resetting, setResetting] = useState(false);
  const today = toISODate(startOfToday());
  const changed = !sameExpiry(draft, trip.inviteExpiry);

  const choose = (kind: Kind) => {
    setDayError("");
    const current = trip.inviteExpiry;
    if (kind !== "date") setDraft({ kind });
    else if (current.kind === "date") setDraft(current);
    else setDraft({ kind, day: suggestedDay(trip) });
  };

  const save = async () => {
    if (draft.kind === "date" && !(draft.day >= today)) {
      setDayError("Choose today or a later date");
      return;
    }
    await run(
      () => setInviteExpiry(trip.id, draft),
      "We couldn’t change when the link stops working. Try again.",
    ).then((saved) => saved && toast("Link settings saved"));
  };

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <FormAlert message={error} />
      <div className="flex flex-wrap items-start gap-3">
        <Field
          label="Link stops working"
          className="min-w-44 flex-1"
          hint={
            draft.kind === "rsvp-deadline" && trip.rsvpDeadline
              ? `At the end of ${formatWeekdayDate(trip.rsvpDeadline)}`
              : undefined
          }
        >
          {(control) => (
            <Select
              {...control}
              value={draft.kind}
              disabled={pending}
              onChange={(e) => choose(e.target.value as Kind)}
            >
              <option value="never">Never</option>
              <option value="rsvp-deadline" disabled={!trip.rsvpDeadline}>
                {trip.rsvpDeadline
                  ? "When RSVPs close"
                  : "When RSVPs close (no deadline set)"}
              </option>
              <option value="date">On a date</option>
            </Select>
          )}
        </Field>
        {draft.kind === "date" && (
          <Field
            label="Last day it works"
            className="min-w-44 flex-1"
            error={dayError}
          >
            {(control) => (
              <input
                {...control}
                type="date"
                min={today}
                value={draft.day}
                disabled={pending}
                onChange={(e) => {
                  setDayError("");
                  setDraft({ kind: "date", day: e.target.value });
                }}
                className={inputClass}
              />
            )}
          </Field>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => setResetting(true)}
          className="mr-auto"
        >
          <RefreshCw aria-hidden />
          Reset link
        </Button>
        {changed && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => {
                setDayError("");
                setDraft(trip.inviteExpiry);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              isLoading={pending}
              onClick={() => void save()}
            >
              Save
            </Button>
          </>
        )}
      </div>

      <ConfirmDialog
        open={resetting}
        onOpenChange={setResetting}
        title="Reset the invite link?"
        description="The old link stops working straight away, so anyone who hasn’t joined yet needs the new one."
        confirmLabel="Reset link"
        cancelLabel="Keep it"
        onConfirm={async () => {
          await resetInviteLink(trip.id);
          toast("Your new invite link is ready");
        }}
        errorMessage="We couldn’t reset the link. Try again."
      />
    </div>
  );
};
