import { useState } from "react";
import { LIVE } from "@/config/env";
import { Plus, X } from "lucide-react";
import { FormAlert } from "@/components/ui/FormAlert";
import {
  Btn,
  Card,
  Confirm,
  Empty,
  Field,
  Notice,
  Page,
  PickOne,
  Pills,
  Stats,
  Toggle,
} from "@/kit/kit";
import { eventPath } from "@/config/navigation";
import { eventDays, many, num, pct, useTitle } from "../lib";
import { useSaving } from "../live/saving";
import { useEv } from "../parts/useEv";
import { totals } from "../stats";
import type { Networking } from "../types";
import { setNetworking, turnNetworking } from "./tell";

/** What attendees may do with each other. The directory itself lives on the event page. */
export function NetworkingPage() {
  const e = useEv();
  useTitle(`Networking, ${e.name}`);
  const n = e.networking;
  const [place, setPlace] = useState("");
  const [stopping, setStopping] = useState(false);
  const { busy, error, run } = useSaving();
  const put = (change: Partial<Networking>) => void setNetworking(e, change);
  const hidden = e.page.saved.off.includes("meet");
  const on = async (yes: boolean) => {
    const done = await run(
      () => turnNetworking(e, yes),
      yes
        ? "Networking is on"
        : "Networking is off. Nobody can see the directory",
    );
    if (done) setStopping(false);
  };
  const tiers = n.tiers ?? [];
  /** The ones that work every day, to start from. Leaving every ticket out would let everybody in. */
  const passes = e.tiers.filter((t) => t.days.length === eventDays(e).length);
  if (!n.on)
    return (
      <Page title="Networking">
        <Empty
          title="Help people find each other"
          mood="hello"
          actions={
            <Btn busy={busy} onClick={() => on(true)}>
              Turn on networking
            </Btn>
          }
        >
          Ticket holders choose to join, say who they are, and ask to meet. Best
          for summits, workshops and markets. You can turn it off at any time.
        </Empty>
        <FormAlert message={error} />
      </Page>
    );
  const people = totals(e).people;
  return (
    <Page
      title="Networking"
      actions={
        <Btn
          kind="soft"
          busy={busy && !stopping}
          onClick={() => (n.joined ? setStopping(true) : on(false))}
        >
          Turn off
        </Btn>
      }
    >
      <Stats
        label="Networking so far"
        items={[
          {
            label: "Joined",
            value: num(n.joined),
            note: people
              ? `${pct(n.joined, people)}% of ticket holders`
              : undefined,
          },
          { label: "Meetings agreed", value: num(n.meetings) },
          { label: "Places to meet", value: num(n.places.length) },
        ]}
      />
      {e.page.live?.off.includes("meet") && !hidden && (
        <Notice
          tone="warn"
          title="Not on your live page yet"
          actions={
            <Btn small kind="white" to={eventPath(e.id, "page?panel=pages")}>
              Open the page builder
            </Btn>
          }
        >
          Publish your page changes and Meet people appears in the menu.
        </Notice>
      )}
      <div className="ev-two">
        <div className="grid gap-3">
          <Toggle
            title="Ask to connect"
            note="People send a request. Nothing is shared until the other person says yes."
            on={n.requests}
            onChange={(requests) => put({ requests })}
          />
          <Toggle
            title="Messages"
            note="Only between people who have connected"
            on={n.messages}
            onChange={(messages) => put({ messages })}
            disabled={!n.requests}
          />
          {/* Nothing swaps details yet, so a real event doesn't offer it. */}
          {!LIVE && (
            <Toggle
              title="Swap details by scanning a badge"
              note="Each person approves the swap on their own phone"
              on={n.scan}
              onChange={(scan) => put({ scan })}
            />
          )}
          <h2 className="k-h2 mt-6">Who can join</h2>
          <PickOne
            label="Who can join"
            value={n.who}
            onPick={(who) =>
              put({
                who,
                ...(LIVE && {
                  tiers:
                    who === "everyone"
                      ? []
                      : (passes.length ? passes : e.tiers).map((t) => t.id),
                }),
              })
            }
            items={[
              { id: "everyone", title: "Anyone with a ticket" },
              {
                id: "passes",
                title: LIVE ? "Only some tickets" : "Only full passes",
                note: "Leaves out tickets for a single part, like a dinner",
                off: LIVE && !e.tiers.length,
              },
            ]}
          />
          {LIVE && n.who === "passes" && (
            <Pills
              label="Which tickets"
              value={tiers}
              onPick={(id) => {
                const next = tiers.includes(id)
                  ? tiers.filter((t) => t !== id)
                  : [...tiers, id];
                if (next.length) put({ tiers: next });
              }}
              items={e.tiers}
            />
          )}
        </div>
        <Card title="Meetings" note="People book these with each other.">
          <div className="grid gap-5">
            <div className="grid gap-3">
              <span className="k-legend">How long</span>
              <Pills
                label="How long"
                value={String(n.slot)}
                onPick={(s) => put({ slot: Number(s) })}
                items={["10", "20", "30"].map((m) => ({
                  id: m,
                  name: `${m} minutes`,
                }))}
              />
            </div>
            <div className="grid gap-3">
              <span className="k-legend">Where they can meet</span>
              {n.places.length > 0 ? (
                <ul className="ev-tags">
                  {n.places.map((p) => (
                    <li key={p}>
                      {p}
                      <button
                        type="button"
                        aria-label={`Remove ${p}`}
                        onClick={() =>
                          put({ places: n.places.filter((x) => x !== p) })
                        }
                      >
                        <X aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="k-soft">Add a place and people can book it.</p>
              )}
              <form
                className="ev-addline one"
                onSubmit={(x) => {
                  x.preventDefault();
                  const p = place.trim();
                  if (!p || n.places.includes(p)) return;
                  put({ places: [...n.places, p] });
                  setPlace("");
                }}
              >
                <Field
                  label="Add a place"
                  value={place}
                  maxLength={40}
                  onChange={(x) => setPlace(x.target.value)}
                  placeholder="Courtyard benches"
                  autoComplete="off"
                />
                <button type="submit" className="k-x" aria-label="Add place">
                  <Plus aria-hidden />
                </button>
              </form>
            </div>
          </div>
        </Card>
      </div>
      <FormAlert message={stopping ? "" : error} />
      <Notice title="People choose what they share">
        {many(people - n.joined, "ticket holder")}{" "}
        {people - n.joined === 1 ? "hasn’t" : "haven’t"} joined, and nobody can
        see them. Anyone can leave the directory, block someone or report a
        message, and reports come to you.
      </Notice>
      <Confirm
        open={stopping}
        onClose={() => setStopping(false)}
        title="Turn off networking?"
        action="Turn it off"
        danger
        busy={busy}
        onConfirm={() => on(false)}
      >
        {many(n.joined, "person has", "people have")} joined
        {n.meetings > 0 && `, with ${many(n.meetings, "meeting")} agreed`}. They
        won’t be able to find or message each other. If you turn it back on,
        everything comes back.
        <FormAlert message={error} />
      </Confirm>
    </Page>
  );
}
