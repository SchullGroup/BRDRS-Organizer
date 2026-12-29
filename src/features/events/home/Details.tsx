import { useEffect, useState } from "react";
import { useBlocker, useLocation } from "react-router-dom";
import { Card, Confirm, Notice, Page, Toggle } from "@/kit/kit";
import { SaveBar } from "@/components/SaveBar";
import { toast } from "@/kit/toast";
import { showMistake } from "@/lib/showMistake";
import { many, useTitle } from "../lib";
import { check, type Bad, type Known } from "../parts/check";
import {
  AgeFields,
  BasicsFields,
  WhenFields,
  WhereFields,
} from "../parts/fields";
import { useEv } from "../parts/useEv";
import { totals } from "../stats";
import { edit, setDates } from "../store";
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
});

export function Details() {
  const e = useEv();
  useTitle(`Details, ${e.name}`);
  const { hash } = useLocation();
  const [v, setV] = useState(() => known(e));
  const [bad, setBad] = useState<Bad>({});
  const [asking, setAsking] = useState(false);
  const saved = known(e);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const people = totals(e).people;
  const moved =
    v.start !== saved.start ||
    v.end !== saved.end ||
    v.venue !== saved.venue ||
    v.at !== saved.at;
  const leave = useBlocker(dirty);
  const set = (change: Partial<Known>) => {
    setV((old) => ({ ...old, ...change }));
    setBad({});
  };
  useEffect(() => {
    if (hash) document.querySelector(hash)?.scrollIntoView();
  }, [hash]);

  const write = (tell: boolean) => {
    const { start, end, ...rest } = v;
    edit(e.id, { ...rest, people: e.people });
    if (start && end && (start !== e.start || end !== e.end)) {
      setDates(e.id, { start, end });
      if (e.status === "postponed") edit(e.id, { status: "onsale" });
    }
    setAsking(false);
    toast(
      tell
        ? `Changes saved. ${many(people, "person", "people")} told`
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
    else write(false);
  };

  return (
    <Page
      title="Event details"
      intro="The facts. How your page looks is set in Event page."
    >
      {e.status === "cancelled" && (
        <Notice tone="bad" title="This event is cancelled">
          Changes here won’t be seen by anyone.
        </Notice>
      )}
      <div className="ev-details">
        <Card title="About">
          <div className="k-form gap-5!">
            <BasicsFields v={v} set={set} bad={bad} />
          </div>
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
              <div className="k-form gap-5!">
                <WhenFields v={v} set={set} bad={bad} />
              </div>
            </Card>
          </div>
          <div id="where" className="scroll-mt-6">
            <Card title="Venue">
              <div className="k-form gap-5!">
                <WhereFields
                  v={v}
                  set={set}
                  bad={bad}
                  sold={
                    e.orders.some((o) => o.total > 0) || e.masquerade.length > 0
                  }
                />
              </div>
            </Card>
          </div>
        </div>
        <Card title="Age rules">
          <div className="k-form gap-5!">
            <AgeFields v={v} set={set} />
          </div>
        </Card>
        <Card title="Mas band">
          <Toggle
            title="This event also runs a mas band"
            note="Adds Costumes to your menu: sections, sizes, deposits and balances"
            on={v.mas}
            onChange={(mas) => set({ mas })}
          />
        </Card>
      </div>
      <SaveBar
        show={dirty}
        onSave={save}
        onUndo={() => {
          setV(saved);
          setBad({});
        }}
      />
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title="Tell people about this change?"
        action="Save and tell them"
        onConfirm={() => write(true)}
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
