import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Field, inputClass } from "@/components/form/Field";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAction } from "@/hooks/useAction";
import { formatMoney, formatTimeAgo, shortName } from "@/components/format";
import { toast } from "@/kit/toast";
import { useTrips } from "@/stores/trips-context";
import type { Dispute, Trip } from "@/types/trip";

/** Where the overview's "Resolve disputes" lands: `splits#disputes`. */
export const DISPUTES_SECTION = "disputes";

const STATUS: Record<Dispute["status"], { label: string; tone: BadgeTone }> = {
  open: { label: "Needs a reply", tone: "warning" },
  resolved: { label: "Sorted", tone: "success" },
  dismissed: { label: "Turned down", tone: "neutral" },
};

type Decision = "resolved" | "dismissed";

/** Payment disputes members raised in the app, open ones first. */
export const DisputesCard = ({ trip }: { trip: Trip }) => {
  const { hash } = useLocation();
  const section = useRef<HTMLDivElement>(null);
  const [answering, setAnswering] = useState<{
    dispute: Dispute;
    decision: Decision;
  } | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const shown = trip.disputes.length > 0;

  useEffect(() => {
    if (shown && hash === `#${DISPUTES_SECTION}`) {
      section.current?.scrollIntoView({ block: "start" });
    }
  }, [hash, shown]);

  if (!shown) return null;
  const open = trip.disputes.filter((d) => d.status === "open").length;

  return (
    <div id={DISPUTES_SECTION} ref={section} className="scroll-mt-4">
      <SectionCard
        title="Problems people have raised"
        note={open > 0 ? undefined : "You’ve answered all of them."}
      >
        <ul className="o-list -my-4">
          {trip.disputes.map((dispute) => {
            const status = STATUS[dispute.status];
            return (
              <li key={dispute.id} className="flex flex-col gap-1.5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 flex-1 font-semibold">
                    {dispute.title}
                    {dispute.amount !== null &&
                      `, ${formatMoney(dispute.amount, trip.currency)}`}
                  </p>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </div>
                {dispute.description && (
                  <p className="text-[15px] text-pretty text-(--soft)">
                    {dispute.description}
                  </p>
                )}
                <p className="text-[14px] text-(--soft)">
                  From {shortName(dispute.raisedBy)},{" "}
                  <time dateTime={dispute.raisedAt}>
                    {formatTimeAgo(dispute.raisedAt).toLowerCase()}
                  </time>
                </p>
                {dispute.resolution && (
                  <p className="mt-1.5 rounded-[14px] bg-(--raise) px-4 py-3 text-[15px]">
                    {dispute.resolution}
                  </p>
                )}
                {dispute.status === "open" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(["resolved", "dismissed"] as const).map((decision) => (
                      <Button
                        key={decision}
                        size="sm"
                        variant={
                          decision === "resolved" ? "primary" : "outline"
                        }
                        onClick={() => {
                          setAnswering({ dispute, decision });
                          setDialogOpen(true);
                        }}
                      >
                        {decision === "resolved"
                          ? "Reply and sort it"
                          : "Turn it down"}
                        <span className="sr-only">: {dispute.title}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </SectionCard>
      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={
          answering?.decision === "dismissed"
            ? "Turn this down?"
            : "Sort this out"
        }
        description={answering?.dispute.title}
        className="slim"
      >
        {answering && (
          <AnswerForm
            key={`${answering.dispute.id}-${answering.decision}`}
            trip={trip}
            dispute={answering.dispute}
            decision={answering.decision}
            onDone={() => setDialogOpen(false)}
          />
        )}
      </Dialog>
    </div>
  );
};

const AnswerForm = ({
  trip,
  dispute,
  decision,
  onDone,
}: {
  trip: Trip;
  dispute: Dispute;
  decision: Decision;
  onDone: () => void;
}) => {
  const { resolveDispute } = useTrips();
  const { pending, error, run } = useAction();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const who = shortName(dispute.raisedBy);

  return (
    <form
      noValidate
      className="mt-6 flex flex-col gap-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const resolution = text.trim();
        if (resolution.length < 3) {
          setProblem(`Tell ${who} what was decided`);
          return;
        }
        setProblem("");
        const done = await run(
          () => resolveDispute(trip.id, dispute.id, decision, resolution),
          "We couldn’t save that. Try again.",
        );
        if (!done) return;
        onDone();
        toast(`${who} has your reply`);
      }}
    >
      <FormAlert message={error} />
      <Field
        label={`Your reply to ${who}`}
        hint="They’ll get this as a message."
        error={problem}
      >
        {(control) => (
          <textarea
            {...control}
            rows={4}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              decision === "resolved"
                ? "We’ve refunded the difference to your wallet."
                : "The charge was right: it covered the boat for everyone."
            }
            className={inputClass}
          />
        )}
      </Field>
      <div className="o-foot">
        <Button
          type="submit"
          variant={decision === "resolved" ? "primary" : "destructive"}
          isLoading={pending}
        >
          {decision === "resolved" ? "Send and mark sorted" : "Turn it down"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onDone}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
};
