import { useState } from "react";
import { Check, Send } from "lucide-react";
import { Chip } from "@/components/form/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import {
  lastAsked,
  requirementProgress,
  type RequirementProgress,
} from "@/lib/documents";
import { firstName, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Member, Trip } from "@/types/trip";

interface RequestDocsDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const RequestDocsDialog = ({
  trip,
  open,
  onOpenChange,
}: RequestDocsDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<Send className="size-5" />}
    title="Request documents"
    description="Ask members to upload their own travel documents"
  >
    {/* Mounted only while open, so it starts from what's missing now. */}
    <RequestForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

type Status = "uploaded" | "missing" | "asked" | "none";

function statusOf(
  trip: Trip,
  gap: RequirementProgress,
  member: Member,
): Status {
  if (gap.uploaded.some((m) => m.id === member.id)) return "uploaded";
  if (!gap.missing.some((m) => m.id === member.id)) return "none";
  return lastAsked(trip, gap.docType, member.id) ? "asked" : "missing";
}

const STATUS_TEXT: Record<Status, { label: string; tone: string }> = {
  uploaded: { label: "Uploaded", tone: "text-green-600" },
  missing: { label: "Missing", tone: "text-red-600" },
  asked: { label: "Asked today", tone: "text-amber-700" },
  none: { label: "—", tone: "text-slate-400" },
};

const RequestForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { requestDocuments } = useTrips();
  const { pending, error, run } = useAction();
  const progress = requirementProgress(trip);
  const gaps = progress.filter((p) => p.canAsk.length > 0);
  const complete = progress.every((p) => !p.missing.length);
  const [chosen, setChosen] = useState(gaps.map((g) => g.docType));
  const picked = gaps.filter((g) => chosen.includes(g.docType));

  /** Who can be asked for at least one of the documents picked. */
  const askable = (member: Member) =>
    picked.some((g) => g.canAsk.some((m) => m.id === member.id));
  // Everyone on the trip who's asked for any of these, you included.
  const people = trip.members.filter((m) =>
    gaps.some(
      (g) =>
        g.uploaded.some((u) => u.id === m.id) ||
        g.missing.some((u) => u.id === m.id),
    ),
  );
  const [selected, setSelected] = useState(() =>
    people.filter(askable).map((m) => m.id),
  );
  const asking = people.filter((m) => askable(m) && selected.includes(m.id));
  const others = people.filter((m) => askable(m) && !selected.includes(m.id));

  const requests = picked.flatMap((g) =>
    g.canAsk
      .filter((m) => asking.some((a) => a.id === m.id))
      .map((m) => ({ docType: g.docType, memberId: m.id })),
  );

  const toggle = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const submit = async () => {
    const done = await run(
      () => requestDocuments(trip, requests),
      "We couldn't send every request. Try again.",
    );
    if (done) onDone();
  };

  if (!gaps.length) {
    return (
      <div className="mt-5 flex flex-col gap-5">
        <p className="text-[15px] text-slate-700">
          {!trip.docSettings.required.length
            ? "Nothing's required yet. Pick documents under “Required from every member” first."
            : complete
              ? "Everyone has uploaded every required document."
              : "There's no one to ask: people who haven't joined yet can't be notified."}
        </p>
        <div className="flex justify-end">
          <Button onClick={onDone}>Done</Button>
        </div>
      </div>
    );
  }

  const sendLabel =
    asking.length === 1
      ? `Send request to ${firstName(asking[0].name)}`
      : asking.length
        ? `Send to ${plural(asking.length, "person", "people")}`
        : "Send request";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <FormAlert message={error} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm text-slate-700">
          What to ask for
        </legend>
        <div className="flex flex-wrap gap-2">
          {gaps.map((gap) => {
            const on = chosen.includes(gap.docType);
            return (
              <Chip
                key={gap.docType}
                selected={on}
                onClick={() => setChosen((list) => toggle(list, gap.docType))}
              >
                <span className="flex items-center gap-1.5">
                  {on && <Check aria-hidden className="size-3.5" />}
                  {gap.label}
                </span>
              </Chip>
            );
          })}
        </div>
      </fieldset>

      <fieldset aria-labelledby="ask-people" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p id="ask-people" className="text-sm text-slate-700">
            Ask these people
          </p>
          {others.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSelected((list) => [...list, ...others.map((m) => m.id)])
              }
              className="cursor-pointer rounded text-sm font-medium text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Select others missing something ({others.length})
            </button>
          )}
        </div>
        <ul className="flex max-h-72 flex-col divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200">
          {people.map((member) => {
            const id = `ask-${member.id}`;
            const can = askable(member);
            const why = member.isYou
              ? "That's you"
              : !member.hasAccount
                ? "Hasn't joined yet, so can't be notified"
                : undefined;
            return (
              <li
                key={member.id}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5",
                  !can && "opacity-60",
                )}
              >
                <input
                  id={id}
                  type="checkbox"
                  disabled={!can}
                  checked={can && selected.includes(member.id)}
                  onChange={() =>
                    setSelected((list) => toggle(list, member.id))
                  }
                  className="size-4.5 shrink-0 cursor-pointer accent-blue-500 disabled:cursor-not-allowed"
                />
                <Avatar name={member.name} single className="size-7" />
                <label
                  htmlFor={id}
                  className={cn(
                    "min-w-0 flex-1",
                    can ? "cursor-pointer" : "cursor-default",
                  )}
                >
                  <span className="block truncate text-[15px] text-slate-900">
                    {member.isYou ? `${member.name} (you)` : member.name}
                  </span>
                  {why && (
                    <span className="block text-xs text-slate-500">{why}</span>
                  )}
                </label>
                <dl className="flex shrink-0 flex-col items-end gap-0.5 text-xs sm:flex-row sm:gap-3">
                  {picked.map((gap) => {
                    const status = STATUS_TEXT[statusOf(trip, gap, member)];
                    return (
                      <div key={gap.docType} className="flex gap-1">
                        <dt className="text-slate-500">{gap.label}:</dt>
                        <dd className={status.tone}>{status.label}</dd>
                      </div>
                    );
                  })}
                </dl>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p className="mr-auto text-xs text-slate-500">
          They get a notification in the BRDRS app
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button type="submit" isLoading={pending} disabled={!requests.length}>
          {sendLabel}
        </Button>
      </div>
    </form>
  );
};
