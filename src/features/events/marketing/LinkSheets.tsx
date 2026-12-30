import { useState } from "react";
import { Btn, Field, Lines, Select, Sheet } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { showMistake } from "@/lib/showMistake";
import { many, money, newId, num } from "../lib";
import { useEv } from "../parts/useEv";
import { isOver } from "../stats";
import { edit } from "../store";
import type { Ev } from "../types";
import { CopyLink } from "./CopyLink";
import {
  linkTo,
  marketing,
  newCode,
  share,
  shownLink,
  sources,
  WHERE,
} from "./sums";
import type { TrackLink } from "./types";

const putLinks = (e: Ev, change: (all: TrackLink[]) => TrackLink[]) =>
  edit(e.id, (x) => ({
    marketing: { ...marketing(x), links: change(marketing(x).links) },
  }));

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
    const id = newId();
    putLinks(e, (all) => [
      ...all,
      { id, name: clean, where, code: newCode(e, clean), visits: 0, on: true },
    ]);
    toast("Link made");
    onMade(id);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="New tracking link"
      actions={<Btn onClick={make}>Make link</Btn>}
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
  const l = marketing(e).links.find((x) => x.id === id);
  if (!l) return null;
  const came = sources(e).of(l.id);
  const unused = !l.visits && !came.tickets;
  const flip = () => {
    putLinks(e, (all) =>
      all.map((x) => (x.id === l.id ? { ...x, on: !x.on } : x)),
    );
    toast(l.on ? "Link turned off" : "Link turned on");
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={l.name}
      actions={
        !isOver(e) && (
          <>
            <Btn kind="soft" onClick={flip}>
              {l.on ? "Turn off" : "Turn on"}
            </Btn>
            {unused && (
              <Btn
                kind="ghost"
                onClick={() => {
                  putLinks(e, (all) => all.filter((x) => x.id !== l.id));
                  toast(`${l.name} deleted`, {
                    label: "Undo",
                    run: () => putLinks(e, (all) => [...all, l]),
                  });
                  onClose();
                }}
              >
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
      </div>
    </Sheet>
  );
}
