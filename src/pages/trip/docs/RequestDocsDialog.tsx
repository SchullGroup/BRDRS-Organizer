import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { requirementProgress } from "@/lib/documents";
import { firstName, plural } from "@/lib/format";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";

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
    description="Everyone missing a required document gets a notification in the BRDRS app."
  >
    <RequestForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const RequestForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { requestDocuments } = useTrips();
  const { pending, error, run } = useAction();
  const progress = requirementProgress(trip);
  const gaps = progress.filter((p) => p.canAsk.length > 0);
  const complete = progress.every((p) => !p.missing.length);
  const [chosen, setChosen] = useState(gaps.map((g) => g.docType));
  const requests = gaps
    .filter((g) => chosen.includes(g.docType))
    .flatMap((g) =>
      g.canAsk.map((m) => ({ docType: g.docType, memberId: m.id })),
    );
  const people = new Set(requests.map((r) => r.memberId)).size;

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
        <legend className="mb-1.5 text-sm text-slate-700">Ask for</legend>
        <ul className="flex flex-col divide-y divide-slate-200 rounded-xl border border-slate-200">
          {gaps.map((gap) => {
            const id = `request-${gap.docType}`;
            const checked = chosen.includes(gap.docType);
            return (
              <li key={gap.docType} className="flex items-start gap-3 p-3">
                <input
                  id={id}
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setChosen((list) =>
                      checked
                        ? list.filter((r) => r !== gap.docType)
                        : [...list, gap.docType],
                    )
                  }
                  className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-blue-500"
                />
                <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                  <span className="block text-[15px] text-slate-900">
                    {gap.label}
                  </span>
                  <span className="block text-xs text-slate-500">
                    Missing:{" "}
                    {gap.canAsk.map((m) => firstName(m.name)).join(", ")}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p className="mr-auto text-[15px] text-slate-600">
          {people
            ? `Goes to ${plural(people, "person", "people")}`
            : "Choose at least one"}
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
          Send request
        </Button>
      </div>
    </form>
  );
};
