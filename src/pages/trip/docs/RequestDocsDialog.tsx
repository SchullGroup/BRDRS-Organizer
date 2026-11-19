import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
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
    description="Everyone missing a required document gets a push notification with an upload link."
  >
    <RequestForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const RequestForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { requestDocuments } = useTrips();
  const gaps = trip.docSettings.required
    .map((r) => requirementProgress(trip, r))
    .filter((p) => p.missing.length > 0);
  const [chosen, setChosen] = useState(gaps.map((g) => g.requirement));
  const requests = gaps
    .filter((g) => chosen.includes(g.requirement))
    .flatMap((g) =>
      g.missing.map((m) => ({ requirement: g.requirement, memberId: m.id })),
    );
  const people = new Set(requests.map((r) => r.memberId)).size;

  if (!trip.docSettings.required.length || !gaps.length) {
    return (
      <div className="mt-5 flex flex-col gap-5">
        <p className="text-[15px] text-slate-700">
          {trip.docSettings.required.length
            ? "Everyone going has uploaded every required document."
            : "Nothing's required yet. Pick documents under “Required from every member” first."}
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
        requestDocuments(trip.id, requests);
        onDone();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm text-slate-700">Ask for</legend>
        <ul className="flex flex-col divide-y divide-slate-200 rounded-xl border border-slate-200">
          {gaps.map((gap) => {
            const id = `request-${gap.requirement}`;
            const checked = chosen.includes(gap.requirement);
            return (
              <li key={gap.requirement} className="flex items-start gap-3 p-3">
                <input
                  id={id}
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setChosen((list) =>
                      checked
                        ? list.filter((r) => r !== gap.requirement)
                        : [...list, gap.requirement],
                    )
                  }
                  className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-blue-500"
                />
                <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                  <span className="block text-[15px] text-slate-900">
                    {gap.requirement}
                  </span>
                  <span className="block text-xs text-slate-500">
                    Missing:{" "}
                    {gap.missing.map((m) => firstName(m.name)).join(", ")}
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
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!requests.length}>
          Send request
        </Button>
      </div>
    </form>
  );
};
