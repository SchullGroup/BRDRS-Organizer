import { useState } from "react";
import { useAction } from "@/hooks/useAction";
import { Btn, Pills, Sheet, TextArea } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { day, daysTo, first, lateBy, money, names, owed, toCome } from "./lib";
import type { Actions } from "./actions";
import { Failed } from "./Gate";
import type { GroupTrip, Person } from "./types";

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
  does,
  who,
  onClose,
}: {
  trip: GroupTrip;
  does: Actions;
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
      {who && <Remind {...{ trip, does, who, onClose }} />}
    </Sheet>
  );
}
function Remind({
  trip,
  does,
  who,
  onClose,
}: {
  trip: GroupTrip;
  does: Actions;
  who: string[];
  onClose: () => void;
}) {
  const all = trip.people.filter(
      (p) => !p.you && (who.includes(p.id) || lateBy(p) > 0),
    ),
    [picked, setPicked] = useState(who),
    [tone, setTone] = useState<Tone>("soft"),
    [text, setText] = useState(TEXT.soft.replace("{trip}", trip.name)),
    { pending, error, run } = useAction();
  const to = all.filter((p) => picked.includes(p.id)),
    one = to[0],
    just = to.filter((p) => p.reminded && daysTo(p.reminded) > -3);
  const fill = (p: Person) => {
    const next = toCome(p)[0];
    return text
      .replaceAll("{name}", first(p))
      .replaceAll(
        "{amount}",
        money(lateBy(p) || next?.amount || owed(p), trip.currency),
      )
      .replaceAll(
        "{due}",
        next
          ? `${daysTo(next.on) < 0 ? "was" : "is"} due on ${day(next.on)}`
          : "is still to pay",
      );
  };
  const shown = one ? fill(one) : "";
  // Notification G3, by push, email and text depending on what each person has.
  const send = async () => {
    const sent = await run(
      () => does.remind(to.map((p) => ({ id: p.id, text: fill(p) }))),
      "We couldn’t send the reminder. Try again.",
    );
    if (!sent) return;
    toast(
      `${names(to.map(first))} ${to.length === 1 ? "has" : "have"} been reminded`,
    );
    onClose();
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
      <Failed>{error}</Failed>
      <div className="flex flex-wrap gap-2.5">
        <Btn
          busy={pending}
          disabled={!to.length || !text.trim()}
          onClick={() => void send()}
        >
          {to.length > 1 ? `Remind ${to.length} people` : "Send the reminder"}
        </Btn>
        <Btn kind="soft" onClick={onClose}>
          Not now
        </Btn>
      </div>
    </div>
  );
}
