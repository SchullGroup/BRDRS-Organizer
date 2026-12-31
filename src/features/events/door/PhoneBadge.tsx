/* The badge people carry on their phone instead of, or as well as, a printed one. */
import type { CSSProperties } from "react";
import { BatteryFull, Check, Signal, X } from "lucide-react";
import { LIVE } from "@/config/env";
import { PickOne, Pills, Toggle } from "@/kit/kit";
import { day as dayName, eventDays, many } from "../lib";
import { Phone, QR } from "../parts/bits";
import { textOn } from "../skin";
import type { BadgeDesign, Ev, PhoneBadge as Rules } from "../types";
import { BATCHES, wearers, type Wearer } from "./badge";
import { onPhone, rulesOf, switchPhone, type When } from "./phoneRules";
import "./phone.css";

const START: Record<Rules["from"], { title: string; note: string }> = {
  ticket: {
    title: "As soon as they have a ticket",
    note: "The code to scan wakes up on the day",
  },
  eve: {
    title: "The day before",
    note: LIVE ? "From midnight" : "With a message to say it’s there",
  },
  day: {
    title: LIVE ? "On the day" : "When doors open",
    note: "Good when plans may still change",
  },
};

/** The whole screen of a phone, the way someone holds it up. */
export function PhonePreview({
  e,
  b,
  who,
  at,
}: {
  e: Ev;
  b: BadgeDesign;
  who: Wearer;
  at: When;
}) {
  const d = e.page.saved,
    days = eventDays(e),
    open = e.start?.slice(11, 16) ?? "09:41";
  return (
    <Phone
      className="bg-phone"
      style={
        {
          "--fill": d.accent,
          "--on": textOn(d.accent),
        } as CSSProperties
      }
    >
      <div className="scr">
        <div className="top">
          <div className="sys" aria-hidden>
            <span>{open}</span>
            <span>
              <Signal />
              <BatteryFull />
            </span>
          </div>
          <i className="x" aria-hidden>
            <X />
          </i>
          <i className="hole" />
          <b>{d.title || e.name}</b>
        </div>
        <div className="card">
          {b.photo && who.img && <img src={who.img} alt="" />}
          <strong data-long={(who.name?.length ?? 0) > 16 || undefined}>
            {who.name ?? "Their name"}
          </strong>
          {b.company && who.role && <p>{who.role}</p>}
          <p className="pass">
            {who.kind}
            {b.days && days.length > 1 && (
              <span>
                {who.days.length === days.length
                  ? "All days"
                  : who.days.map((x) => dayName(x)).join(", ")}
              </span>
            )}
          </p>
          {at === "day" ? (
            <QR seed={who.code ?? who.id} label="" />
          ) : (
            <p className="wait">
              The code appears on{" "}
              <b>{days[0] ? dayName(days[0]) : "the day"}</b>
            </p>
          )}
        </div>
        <p className="kept">
          <Check aria-hidden />
          Saved on this phone
        </p>
      </div>
    </Phone>
  );
}

/** Everything there is to choose about it. */
export function PhoneRules({
  e,
  b,
  put,
}: {
  e: Ev;
  b: BadgeDesign;
  put: (change: Partial<BadgeDesign>) => void;
}) {
  const on = onPhone(e),
    rules = rulesOf(b),
    set = (change: Partial<Rules>) => put({ phone: { ...rules, ...change } }),
    count = wearers(e, rules.who).length;
  return (
    <>
      <div className="grid gap-3">
        <Toggle
          title="Give people a badge on their phone"
          note="It sits with their ticket. You can still print some"
          on={on}
          onChange={(v) => switchPhone(e, v)}
        />
        {on && (
          <p className="k-soft leading-relaxed">
            In the BRDRS app it opens with no signal. On your event page they
            open it before they lose signal, and keep the page open.
          </p>
        )}
      </div>
      {on && (
        <>
          {/* On a real event it goes with the ticket, so nobody without one has it. */}
          <div className="grid gap-3" hidden={LIVE}>
            <span className="k-legend">Who gets one</span>
            <Pills
              label="Who gets one"
              value={rules.who}
              onPick={(id) => {
                const next = rules.who.includes(id)
                  ? rules.who.filter((x) => x !== id)
                  : [...rules.who, id];
                // Nobody at all is what the switch above is for.
                if (next.length) set({ who: next });
              }}
              items={BATCHES.filter(
                (x): x is typeof x & { id: Rules["who"][number] } =>
                  x.id !== "blank",
              )}
            />
            <p className="k-soft">
              {count
                ? `${many(count, "person", "people")} so far. New ones get theirs by themselves.`
                : "Nobody yet. People get theirs as soon as they’re on the list."}
            </p>
          </div>
          {LIVE && (
            <p className="k-soft leading-relaxed">
              Everyone with a ticket in their name gets one. Give your line-up
              and team a free ticket if they need one too.
            </p>
          )}
          <div className="grid gap-3">
            <span className="k-legend">When it appears</span>
            <PickOne
              label="When it appears"
              value={rules.from}
              onPick={(from) => set({ from })}
              items={(Object.keys(START) as Rules["from"][]).map((id) => ({
                id,
                ...START[id],
              }))}
            />
          </div>
        </>
      )}
    </>
  );
}
