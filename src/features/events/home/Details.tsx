import { useEffect, useState, type ReactNode } from "react";
import { useBlocker, useLocation } from "react-router-dom";
import { Card, Confirm, Notice, Page, Toggle } from "@/kit/kit";
import { SaveBar } from "@/components/SaveBar";
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { showMistake } from "@/lib/showMistake";
import { api } from "@/services/api/client";
import { many, useTitle } from "../lib";
import { may } from "../live/may";
import { hosted } from "../live/pictures";
import { useSaving } from "../live/saving";
import { toEv, type RawEvent } from "../live/shape";
import { check, type Bad, type Known } from "../parts/check";
import {
  AgeFields,
  BasicsFields,
  WhenFields,
  WhereFields,
} from "../parts/fields";
import { changed, follow, same } from "../parts/merge";
import { useEv } from "../parts/useEv";
import { zoneOf } from "../places";
import { BandPick } from "../sell/BandPick";
import { totals } from "../stats";
import { edit, findEvent, put, save as saveEvent, setDates } from "../store";
import type { Ev } from "../types";

const known = (e: Ev): Known => ({
  name: e.name,
  kind: e.kind,
  blurb: e.blurb,
  cover: e.cover,
  start: e.start,
  end: e.end,
  city: e.city,
  venue: e.venue,
  address: e.address,
  at: e.at,
  world: e.world,
  currency: e.currency,
  age: e.age,
  ageNote: e.ageNote,
  people: e.people,
  mas: e.mas,
  ...(LIVE && { country: e.country }),
});

/** Sends only what they changed, and says how many people with tickets were told. */
async function send(id: string, v: Known, was: Known) {
  const { cover, ...facts } = changed(v, was);
  let told = 0;
  await saveEvent(
    id,
    async (at) => {
      const { event, ...rest } = await api.patch<{
        event: RawEvent;
        told: number;
      }>(at, {
        ...facts,
        ...(facts.name && { name: facts.name.trim() }),
        ...(cover && { cover: await hosted(cover) }),
        // The hours they typed are the new country's hours.
        ...(facts.country && {
          timezone: zoneOf(facts.country),
          ...(v.start && { start: v.start, end: v.end }),
        }),
      });
      told = rest.told;
      put(toEv(event));
    },
    {},
  );
  return told;
}

/** The facts, for someone whose role can't change them. */
const Locked = ({ when, children }: { when: boolean; children: ReactNode }) => (
  <fieldset
    disabled={when}
    className="k-form gap-5! min-w-0 disabled:pointer-events-none"
  >
    {children}
  </fieldset>
);

export function Details() {
  const e = useEv();
  useTitle(`Details, ${e.name}`);
  const { hash } = useLocation();
  const [v, setV] = useState(() => known(e));
  const [bad, setBad] = useState<Bad>({});
  const [asking, setAsking] = useState(false);
  const { busy, error, run, clear } = useSaving();
  const saved = known(e);
  const [was, setWas] = useState(saved);
  // Somebody else on the team can save while this is open.
  if (!same(was, saved)) {
    setWas(saved);
    setV(follow(v, was, saved));
  }
  const dirty = !same(v, saved);
  const people = totals(e).people;
  const over = LIVE && e.status === "cancelled";
  const moved =
    v.start !== saved.start ||
    v.end !== saved.end ||
    v.venue !== saved.venue ||
    (LIVE
      ? v.city !== saved.city || v.address !== saved.address
      : v.at !== saved.at);
  const leave = useBlocker(dirty);
  const set = (change: Partial<Known>) => {
    setV((old) => ({ ...old, ...change }));
    setBad({});
  };
  useEffect(() => {
    if (hash) document.querySelector(hash)?.scrollIntoView();
  }, [hash]);

  const write = async (tell: boolean) => {
    let told = tell ? people : 0;
    if (LIVE) {
      const ok = await run(async () => {
        told = await send(e.id, v, saved);
      });
      // Their words come back tidied and their photo with an address of its own. Anything typed since stays.
      if (ok) setV((now) => follow(now, v, known(findEvent(e.id) ?? e)));
      setAsking(false);
      if (!ok) return;
    } else {
      const { start, end, ...rest } = v;
      edit(e.id, { ...rest, people: e.people });
      if (start && end && (start !== e.start || end !== e.end)) {
        setDates(e.id, { start, end });
        if (e.status === "postponed") edit(e.id, { status: "onsale" });
      }
      setAsking(false);
    }
    toast(
      told
        ? `Changes saved. ${many(told, "person", "people")} told`
        : "Changes saved",
    );
  };
  const save = () => {
    const wrong = {
      ...check(v, "basics"),
      ...((e.start || v.start) && check(v, "when", e.start)),
      ...((e.venue || v.venue || v.city !== e.city) && check(v, "where")),
    };
    setBad(wrong);
    showMistake();
    if (Object.keys(wrong).length) return;
    if (moved && people) setAsking(true);
    else void write(false);
  };

  return (
    <Page
      title="Event details"
      intro="The facts. How your page looks is set in Event page."
    >
      {e.status === "cancelled" && (
        <Notice tone="bad" title="This event is cancelled">
          {LIVE
            ? "Its details can’t be changed any more."
            : "Changes here won’t be seen by anyone."}
        </Notice>
      )}
      {!over && !may(e, "run") && (
        <Notice
          title={
            may(e, "page")
              ? "You can change the name, photo and words"
              : "You can look, but not change these"
          }
        >
          An owner or a manager can change{" "}
          {may(e, "page") ? "the date, place and age rules" : "them"}.
        </Notice>
      )}
      <div className="ev-details">
        <Card title="About">
          <Locked when={over || !may(e, "page")}>
            <BasicsFields v={v} set={set} bad={bad} />
          </Locked>
        </Card>
        <div className="ev-gap">
          <div id="when" className="scroll-mt-6">
            <Card
              title="Dates and times"
              note={
                people
                  ? `${many(people, "person has", "people have")} tickets. We’ll ask before telling them about a change.`
                  : undefined
              }
            >
              <Locked when={over || !may(e, "run")}>
                <WhenFields v={v} set={set} bad={bad} />
              </Locked>
            </Card>
          </div>
          <div id="where" className="scroll-mt-6">
            <Card title="Venue">
              <Locked when={over || !may(e, "run")}>
                <WhereFields
                  v={v}
                  set={set}
                  bad={bad}
                  sold={
                    e.orders.some((o) => o.total > 0) ||
                    (!LIVE && e.masquerade.length > 0) ||
                    !!e.sums?.people
                  }
                />
              </Locked>
            </Card>
          </div>
        </div>
        <Card title="Age rules">
          <Locked when={over || !may(e, "run")}>
            <AgeFields v={v} set={set} />
          </Locked>
        </Card>
        {LIVE ? (
          <BandPick />
        ) : (
          <Card title="Mas band">
            <Toggle
              title="This event also runs a mas band"
              note="Adds Costumes to your menu: sections, sizes, deposits and balances"
              on={v.mas}
              onChange={(mas) => set({ mas })}
            />
          </Card>
        )}
      </div>
      <SaveBar
        show={dirty}
        pending={busy}
        onSave={save}
        onUndo={() => {
          setV(saved);
          setBad({});
          clear();
        }}
      >
        {error || undefined}
      </SaveBar>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title="Tell people about this change?"
        action="Save and tell them"
        busy={busy}
        onConfirm={() => void write(true)}
      >
        {many(people, "person has", "people have")} tickets, and you’ve changed
        when or where it happens. Saving emails them the new details and sends a
        push notification. Their tickets still work.
      </Confirm>
      <Confirm
        open={leave.state === "blocked"}
        onClose={() => leave.reset?.()}
        title="Leave without saving?"
        action="Leave and lose changes"
        danger
        onConfirm={() => leave.proceed?.()}
      >
        You have changes on this page that aren’t saved.
      </Confirm>
    </Page>
  );
}
