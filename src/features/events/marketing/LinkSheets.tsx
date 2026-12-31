import { useState } from "react";
import { Btn, Field, Lines, Select, Sheet } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { FormAlert } from "@/components/ui/FormAlert";
import { showMistake } from "@/lib/showMistake";
import { many, money, num } from "../lib";
import { may } from "../live/may";
import { tap, useSaving } from "../live/saving";
import { useEv } from "../parts/useEv";
import { isOver } from "../stats";
import { addLink, dropLink, putBack, setLink } from "./actions";
import { CopyLink } from "./CopyLink";
import { linkTo, marketing, share, shownLink, sources, WHERE } from "./sums";

/** Name it, say where it goes, and it's made. The sheet that opens next has the link to copy. */
export function NewLink({
  onClose,
  onMade,
}: {
  onClose: () => void;
  onMade: (id: string) => void;
}) {
  const e = useEv();
  const [name, setName] = useState("");
  const [where, setWhere] = useState(WHERE[0]);
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useSaving();
  const clean = name.trim();
  const bad = !clean
    ? "Give it a name you’ll recognise"
    : marketing(e).links.some(
          (l) => l.name.toLowerCase() === clean.toLowerCase(),
        )
      ? "You already have a link called this"
      : undefined;
  const make = () => {
    setTried(true);
    showMistake();
    if (bad) return;
    void run(async () => onMade(await addLink(e, clean, where)), "Link made");
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="New tracking link"
      actions={
        <Btn busy={busy} onClick={make}>
          Make link
        </Btn>
      }
    >
      <div className="k-form gap-5!">
        <Select
          label="Where will you use it?"
          value={where}
          onChange={(x) => setWhere(x.target.value)}
        >
          {WHERE.map((w) => (
            <option key={w}>{w}</option>
          ))}
        </Select>
        <Field
          label="Name"
          value={name}
          maxLength={40}
          onChange={(x) => setName(x.target.value)}
          error={tried ? bad : undefined}
          hint="It shows at the end of the link, so keep it friendly"
          placeholder="First video"
          autoComplete="off"
        />
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

/** One link: copy it, see how it did, switch it off. */
export function LinkSheet({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const e = useEv();
  const { busy, error, run } = useSaving();
  const l = marketing(e).links.find((x) => x.id === id);
  if (!l) return null;
  const came = sources(e).of(l.id);
  const unused = !l.visits && !came.tickets;
  const flip = () =>
    run(
      () => setLink(e, l.id, !l.on),
      l.on ? "Link turned off" : "Link turned on",
    );
  const drop = async () => {
    if (!(await run(() => dropLink(e, l.id)))) return;
    toast(`${l.name} deleted`, {
      label: "Undo",
      run: () => void tap(() => putBack(e, l)),
    });
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={l.name}
      actions={
        !isOver(e) &&
        may(e, "promos") && (
          <>
            <Btn kind="soft" busy={busy} onClick={flip}>
              {l.on ? "Turn off" : "Turn on"}
            </Btn>
            {unused && (
              <Btn kind="ghost" busy={busy} onClick={drop}>
                Delete
              </Btn>
            )}
          </>
        )
      }
    >
      <div className="ev-gap">
        <CopyLink shown={shownLink(e, l.code)} link={linkTo(e, l.code)} />
        <Lines
          rows={[
            { label: "Used on", value: l.where },
            { label: "Visits", value: num(l.visits) },
            {
              label: "Bought",
              value: `${many(came.buyers, "person", "people")}, ${share(came.buyers, l.visits)}`,
            },
            { label: "Tickets", value: num(came.tickets) },
          ]}
          total={{ label: "Money in", value: money(came.money, e.currency) }}
        />
        <p className="k-soft leading-relaxed">
          {l.on
            ? "If you turn it off it still opens your event page, so nobody lands on a dead link. It stops counting."
            : "This link is off. It still opens your event page, but visits and sales aren’t counted."}
        </p>
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}
