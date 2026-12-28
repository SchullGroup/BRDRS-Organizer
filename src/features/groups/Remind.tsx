import { useState } from "react";
import { Btn, Pills, Sheet, TextArea } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { day, daysTo, first, lateBy, money, names, owed, toCome } from "./lib";
import { remind } from "./store";
import type { GroupTrip } from "./types";

const TONES = [
  { id: "soft", name: "Gentle" },
  { id: "warm", name: "Friendly" },
  { id: "firm", name: "Firm" },
] as const;
type Tone = (typeof TONES)[number]["id"];
/** `{name}`, `{amount}` and `{due}` are filled in for each person. */
const TEXT: Record<Tone, string> = {
  soft: "Hi {name}, just a reminder that {amount} for {trip} {due}. You can pay part of it now if that’s easier.",
  warm: "Hi {name}, {trip} is nearly there and we’re missing {amount} from you. Can you send it this week?",
  firm: "Hi {name}, {amount} {due}. We can’t keep your place without it, so please pay or tell me what’s going on.",
};
export function RemindSheet({
  trip,
  at,
  who,
  onClose,
}: {
  trip: GroupTrip;
  at: string;
  who: string[] | null;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={!!who}
      onClose={onClose}
      title={
        who?.length === 1
          ? `Remind ${first(trip.people.find((p) => p.id === who[0]) ?? trip.people[0])}`
          : "Send a reminder"
      }
    >
      {who && <Remind {...{ trip, at, who, onClose }} />}
    </Sheet>
  );
}
function Remind({
  trip,
  at,
  who,
  onClose,
}: {
  trip: GroupTrip;
  at: string;
  who: string[];
  onClose: () => void;
}) {
  const all = trip.people.filter((p) => who.includes(p.id) || lateBy(p) > 0),
    [picked, setPicked] = useState(who),
    [tone, setTone] = useState<Tone>("soft"),
    [text, setText] = useState(TEXT.soft.replace("{trip}", trip.name)),
    [busy, setBusy] = useState(false);
  const to = all.filter((p) => picked.includes(p.id)),
    one = to[0],
    next = one && toCome(one)[0],
    just = to.filter((p) => p.reminded && daysTo(p.reminded) > -3);
  const shown = one
    ? text
        .replaceAll("{name}", first(one))
        .replaceAll(
          "{amount}",
          money(lateBy(one) || next?.amount || owed(one), trip.currency),
        )
        .replaceAll(
          "{due}",
          next
            ? `${daysTo(next.on) < 0 ? "was" : "is"} due on ${day(next.on)}`
            : "is still to pay",
        )
    : "";
  // TODO(backend): notification G3, by push, email and text depending on what each person has.
  const send = () => {
    setBusy(true);
    setTimeout(() => {
      remind(at, picked);
      toast(
        `${names(to.map(first))} ${to.length === 1 ? "has" : "have"} been reminded`,
      );
      onClose();
    }, 700);
  };
  return (
    <div className="k-form">
      {all.length > 1 && (
        <Pills
          label="Who to remind"
          items={all.map((p) => ({ id: p.id, name: first(p) }))}
          value={picked}
          onPick={(id) =>
            setPicked((x) =>
              x.includes(id) ? x.filter((y) => y !== id) : [...x, id],
            )
          }
        />
      )}
      <Pills
        label="How it sounds"
        items={TONES}
        value={tone}
        onPick={(t) => {
          setTone(t);
          setText(TEXT[t].replace("{trip}", trip.name));
        }}
      />
      <TextArea
        label="Message"
        rows={4}
        maxLength={300}
        value={text}
        onChange={(e) => setText(e.target.value)}
        hint="The parts in brackets are filled in for each person."
      />
      {one && (
        <div className="rounded-(--r) bg-(--raise) px-5 py-4 leading-relaxed">
          <p className="k-soft mb-1 text-sm">
            {to.length > 1 ? `What ${first(one)} will see` : "What they’ll see"}
          </p>
          {shown} <span className="text-(--ink)">Pay now</span>
        </div>
      )}
      {just.length > 0 && (
        <p className="k-soft text-[15px]">
          {names(just.map(first))} {just.length === 1 ? "was" : "were"} last
          reminded on {day(just[0].reminded ?? "")}.
        </p>
      )}
      <div className="flex flex-wrap gap-2.5">
        <Btn busy={busy} disabled={!to.length || !text.trim()} onClick={send}>
          {to.length > 1 ? `Remind ${to.length} people` : "Send the reminder"}
        </Btn>
        <Btn kind="soft" onClick={onClose}>
          Not now
        </Btn>
      </div>
    </div>
  );
}
