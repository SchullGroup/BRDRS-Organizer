import { useState } from "react";
import { LIVE } from "@/config/env";
import { useAction } from "@/hooks/useAction";
import {
  Btn,
  Field,
  Lines,
  Notice,
  PickOne,
  Pills,
  Sheet,
  Timeline,
} from "@/kit/kit";
import { KitLink } from "@/kit/link";
import { toast } from "@/kit/toast";
import {
  addDays,
  day,
  daysTo,
  first,
  lateBy,
  money,
  owed,
  pieces,
  standing,
  toCome,
  today,
  waiting,
} from "./lib";
import type { Actions } from "./actions";
import { Failed } from "./Gate";
import type { GroupTrip, Person } from "./types";

type View = "look" | "change" | "record";
/** One person's payments, beside the list. */
export function PersonSheet({
  trip,
  does,
  id,
  onClose,
  onRemind,
  refundTo,
}: {
  trip: GroupTrip;
  does: Actions;
  id: string | null;
  onClose: () => void;
  onRemind: (id: string) => void;
  /** Left out for co-organisers, who can't send money back. */
  refundTo?: (id: string) => string;
}) {
  const [view, setView] = useState<View>("look"),
    p = trip.people.find((x) => x.id === id);
  const close = () => {
    setView("look");
    onClose();
  };
  return (
    <Sheet
      side
      open={!!p}
      onClose={close}
      title={
        !p
          ? ""
          : view === "change"
            ? `Change how ${first(p)} pays`
            : view === "record"
              ? "Paid another way"
              : p.name
      }
    >
      {p &&
        (view === "change" ? (
          <Change {...{ trip, does, p }} onDone={() => setView("look")} />
        ) : view === "record" ? (
          <Record {...{ trip, does, p }} onDone={() => setView("look")} />
        ) : (
          <Look
            {...{ trip, does, p }}
            go={setView}
            onRemind={() => {
              close();
              onRemind(p.id);
            }}
            refund={refundTo?.(p.id)}
          />
        ))}
    </Sheet>
  );
}

function Look({
  trip,
  does,
  p,
  go,
  onRemind,
  refund,
}: {
  trip: GroupTrip;
  does: Actions;
  p: Person;
  go: (v: View) => void;
  onRemind: () => void;
  refund?: string;
}) {
  const c = trip.currency,
    s = standing(p),
    left = owed(p),
    late = lateBy(p),
    { pending, error, run } = useAction();
  const undo = (payment: string) =>
    void run(
      async () => does.unrecord?.(payment),
      "We couldn’t take it off. Try again.",
    ).then((ok) => ok && toast("Payment taken off"));
  return (
    <div className="grid gap-6">
      <div>
        <p className="k-soft">
          {p.out
            ? "Paid before they dropped out"
            : left
              ? "Left to pay"
              : waiting(p)
                ? LIVE
                  ? "Bank transfer started"
                  : "On its way from their bank"
                : "All paid"}
        </p>
        <p className="groups-amt">
          {money(p.out ? p.paid : left || waiting(p) || p.paid, c)}
        </p>
      </div>
      {s === "returned" && (
        <Notice tone="bad" title="Their bank sent the money back">
          {p.bank?.why && `${p.bank.why}. `}
          {LIVE
            ? "It hasn’t been paid, so remind them to try another way."
            : `We’ve told ${first(p)} and asked for another way to pay.`}
        </Notice>
      )}
      {s === "late" && (
        <Notice tone="bad" title={`${money(late, c)} is late`}>
          {p.reminded
            ? `Last reminded ${day(p.reminded)}.`
            : "They haven’t been reminded by you yet."}
        </Notice>
      )}
      {p.out && (
        <Notice
          tone="warn"
          title={`${first(p)} can’t make it`}
          actions={
            refund &&
            !p.refund &&
            p.paid > 0 && (
              <Btn small to={refund}>
                Sort out the refund
              </Btn>
            )
          }
        >
          {p.out.said ? `“${p.out.said}”` : `Told us on ${day(p.out.on)}.`}
          {p.refund &&
            (p.refund.amount
              ? ` ${money(p.refund.amount, c)} went back on ${day(p.refund.on)}.`
              : " You agreed no refund.")}
        </Notice>
      )}
      <Lines
        rows={[
          { label: "Their share", value: money(p.share, c) },
          { label: "Paid", value: money(p.paid, c) },
          ...(waiting(p)
            ? [
                {
                  label: LIVE ? "By bank transfer, not in yet" : "On its way",
                  value: money(waiting(p), c),
                },
              ]
            : []),
          ...(p.cash
            ? [
                {
                  label: "By hand, not in the group wallet yet",
                  value: money(p.cash, c),
                },
              ]
            : []),
          ...(p.waived ?? []).map((w) => ({
            label: `Let off${w.why ? `. ${w.why}` : ""}`,
            value: money(w.amount, c),
          })),
        ]}
      />
      <Timeline
        items={[
          ...p.history.map((h) => ({
            title: `${money(h.amount, c)} paid`,
            note: (
              <>
                {day(h.on)}, {h.how.toLowerCase()}
                {h.undo && (
                  <>
                    .{" "}
                    <button
                      type="button"
                      className="k-link tap"
                      disabled={pending}
                      onClick={() => h.undo && undo(h.undo)}
                    >
                      Take it off
                    </button>
                  </>
                )}
              </>
            ),
            state: "done" as const,
          })),
          ...(p.bank
            ? [
                {
                  title: `${money(p.bank.amount, c)} from their bank`,
                  note:
                    p.bank.state === "waiting"
                      ? LIVE
                        ? `Started ${day(p.bank.sent)}. It counts once it lands`
                        : `Sent ${day(p.bank.sent)}, usually lands within 4 working days`
                      : `Sent ${day(p.bank.sent)}, then returned`,
                  state: "now" as const,
                },
              ]
            : []),
          ...toCome(p).map((d, i) => ({
            title: `${money(d.amount, c)} ${daysTo(d.on) < 0 ? "was due" : "due"}`,
            note: day(d.on),
            state: i === 0 && !p.bank ? ("now" as const) : undefined,
          })),
        ]}
      />
      <Failed>{error}</Failed>
      {!p.out && left > 0 && (
        <div className="grid gap-2.5">
          {!p.you && (
            <Btn wide onClick={onRemind}>
              Send a reminder
            </Btn>
          )}
          {(!LIVE || left > waiting(p)) && (
            <Btn wide kind="soft" onClick={() => go("change")}>
              Change how they pay
            </Btn>
          )}
          <Btn wide kind="soft" onClick={() => go("record")}>
            Record a payment made another way
          </Btn>
        </div>
      )}
      {!p.out && !p.you && (
        <p className="k-soft text-[15px]">
          Reach them on {p.contact}.
          {refund && (
            <>
              {" "}
              If they can’t come any more,{" "}
              <KitLink className="k-link" to={refund}>
                take them off and refund them
              </KitLink>
              .
            </>
          )}
        </p>
      )}
    </div>
  );
}

const COUNTS = [
  { id: "1", name: "One" },
  { id: "2", name: "Two" },
  { id: "3", name: "Three" },
  { id: "4", name: "Four" },
] as const;
const GAPS = [
  { id: "14", name: "Every two weeks" },
  { id: "30", name: "Every month" },
] as const;
/** More time, or smaller payments. */
function Change({
  trip,
  does,
  p,
  onDone,
}: {
  trip: GroupTrip;
  does: Actions;
  p: Person;
  onDone: () => void;
}) {
  // A bank transfer they've started has its own date, so only the rest can move.
  const rest = LIVE ? { ...p, paid: p.paid + waiting(p) } : p,
    [next, ...later] = toCome(rest),
    soon = addDays(today(), 7);
  const [how, setHow] = useState<"time" | "pieces">(
      p.onPlan ? "pieces" : "time",
    ),
    [start, setStart] = useState(
      LIVE && next && next.on > today() ? addDays(next.on, 7) : soon,
    ),
    [n, setN] = useState<(typeof COUNTS)[number]["id"]>("3"),
    [gap, setGap] = useState<(typeof GAPS)[number]["id"]>("14");
  const left = owed(rest),
    dues =
      how === "time"
        ? LIVE && next
          ? [{ on: start, amount: next.amount }, ...later].sort((a, b) =>
              a.on.localeCompare(b.on),
            )
          : [{ on: start, amount: left }]
        : pieces(left, Number(n)).map((amount, i) => ({
            on: addDays(start, i * Number(gap)),
            amount,
          })),
    last = dues[dues.length - 1];
  const early = !start || daysTo(start) < 1,
    over = daysTo(last.on) > daysTo(trip.start) - 7;
  const { pending, error, run } = useAction();
  const save = async () => {
    const saved = await run(
      () => does.setDues(p.id, dues, how === "pieces"),
      "We couldn’t save the new dates. Try again.",
    );
    if (!saved) return;
    toast(`${first(p)} has the new dates`);
    onDone();
  };
  return (
    <div className="k-form">
      <PickOne
        label="What would help?"
        value={how}
        onPick={setHow}
        items={[
          { id: "time", title: "More time", note: "The same amount, later" },
          {
            id: "pieces",
            title: "Smaller payments",
            note: "Spread what’s left over a few dates",
          },
        ]}
      />
      {how === "pieces" && (
        <>
          <Pills
            label="How many payments"
            items={COUNTS.slice(1)}
            value={n}
            onPick={setN}
          />
          <Pills label="How often" items={GAPS} value={gap} onPick={setGap} />
        </>
      )}
      <Field
        label={how === "pieces" ? "First payment" : "New date"}
        type="date"
        min={addDays(today(), 1)}
        value={start}
        onChange={(e) => setStart(e.target.value)}
        error={early ? "Pick a date after today." : undefined}
      />
      {!early && (
        <Lines
          rows={dues.map((d) => ({
            label: day(d.on, true),
            value: money(d.amount, trip.currency),
          }))}
          total={{ label: "Left to pay", value: money(left, trip.currency) }}
        />
      )}
      {!early && over && (
        <Notice tone="warn" title="That runs very close to the trip">
          The last payment is on {day(last.on)} and you leave on{" "}
          {day(trip.start)}. Final bookings usually need paying a week before.
        </Notice>
      )}
      <Failed>{error}</Failed>
      <div className="flex flex-wrap gap-2.5">
        <Btn
          busy={pending}
          disabled={early || (over && daysTo(last.on) >= daysTo(trip.start))}
          onClick={() => void save()}
        >
          Save and tell {first(p)}
        </Btn>
        <Btn kind="soft" onClick={onDone}>
          Go back
        </Btn>
      </div>
    </div>
  );
}

const HOWS = [
  { id: "Cash", name: "Cash" },
  { id: "Bank transfer", name: "Bank transfer" },
  { id: "Mobile money", name: "Mobile money" },
] as const;
function Record({
  trip,
  does,
  p,
  onDone,
}: {
  trip: GroupTrip;
  does: Actions;
  p: Person;
  onDone: () => void;
}) {
  const left = owed(p),
    [text, setText] = useState(String(left)),
    [how, setHow] = useState<(typeof HOWS)[number]["id"]>("Cash"),
    [on, setOn] = useState(today()),
    n = Number(text.replace(/[^\d.]/g, "")) || 0;
  const bad = !n
      ? "Type how much they gave you."
      : n > left
        ? `They only owe ${money(left, trip.currency)}.`
        : undefined,
    later = !on || daysTo(on) > 0;
  const { pending, error, run } = useAction();
  const save = async () => {
    const saved = await run(
      () => does.record(p.id, { amount: n, how, on }),
      "We couldn’t record the payment. Try again.",
    );
    if (!saved) return;
    toast(`${money(n, trip.currency)} recorded for ${first(p)}`);
    onDone();
  };
  return (
    <div className="k-form">
      <p className="k-soft">
        Use this when {first(p)} paid you directly. It counts towards their
        share, but the money isn’t in the group wallet until you add it.
      </p>
      <Field
        label="Amount"
        inputMode="decimal"
        value={text}
        onChange={(e) => setText(e.target.value)}
        error={text ? bad : undefined}
        hint={`${money(left, trip.currency)} left to pay`}
      />
      <Pills label="How they paid" items={HOWS} value={how} onPick={setHow} />
      <Field
        label="When"
        type="date"
        max={today()}
        value={on}
        onChange={(e) => setOn(e.target.value)}
        error={later ? "Choose today or an earlier day." : undefined}
      />
      <Failed>{error}</Failed>
      <div className="flex flex-wrap gap-2.5">
        <Btn
          busy={pending}
          disabled={!!bad || later}
          onClick={() => void save()}
        >
          Record {n && !bad ? money(n, trip.currency) : "it"}
        </Btn>
        <Btn kind="soft" onClick={onDone}>
          Go back
        </Btn>
      </div>
    </div>
  );
}
