import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LIVE } from "@/config/env";
import { BarList } from "@/kit/charts";
import {
  Btn,
  Card,
  Empty,
  Notice,
  Page,
  Status,
  Table,
  type Tone,
} from "@/kit/kit";
import { toast } from "@/kit/toast";
import {
  copy,
  many,
  money,
  num,
  pct,
  toCents,
  useShow,
  useTitle,
} from "../lib";
import { may } from "../live/may";
import { Head } from "../parts/bits";
import { Off } from "../parts/Off";
import { useEv } from "../parts/useEv";
import { isOver, totals } from "../stats";
import { sampleInvite } from "./actions";
import { AdIds } from "./AdIds";
import { LinkSheet, NewLink } from "./LinkSheets";
import { NewSeller, SellerSheet } from "./SellerSheets";
import {
  add,
  linkTo,
  marketing,
  NONE,
  owedTo,
  paidTo,
  payWords,
  share,
  sources,
} from "./sums";
import type { Seller } from "./types";
import "./marketing.css";

const STATE: Record<Seller["state"], { tone: Tone; name: string }> = {
  invited: { tone: "warn", name: "Not answered" },
  selling: { tone: "good", name: "Selling" },
  paused: { tone: "plain", name: "Paused" },
  removed: { tone: "plain", name: "Removed" },
  declined: { tone: "plain", name: "Said no" },
};
const DONE: { tone: Tone; name: string } = { tone: "plain", name: "Finished" };
const KIND: Record<Seller["kind"], string> = {
  promoter: "Promoter",
  host: "Host",
};

/** Where tickets come from: links the organiser posts, and people who sell for them. */
export function MarketingPage() {
  const e = useEv();
  useTitle(`Marketing, ${e.name}`);
  const empty = useShow() === "empty";
  const [params, setParams] = useSearchParams();
  const adding = params.get("new");
  const start = (what: "link" | "seller") =>
    setParams({ new: what }, { replace: true });
  const stop = () => setParams({}, { replace: true });
  const [link, setLink] = useState<string | null>(null);
  const [seller, setSeller] = useState<string | null>(null);
  // The backend says each one once, so it's kept for as long as this page is open.
  const [invites, setInvites] = useState<Record<string, string>>({});
  const keepInvite = (id: string, link: string) =>
    setInvites((all) => ({ ...all, [id]: link }));
  const posts = may(e, "promos");
  const runs = may(e, "run");

  const m = empty ? NONE : marketing(e);
  const from = sources(e);
  const byMoney = (a: { id: string }, b: { id: string }) =>
    from.of(b.id).money - from.of(a.id).money;
  const links = [...m.links].sort(
    (a, b) => Number(b.on) - Number(a.on) || byMoney(a, b),
  );
  // Someone who was removed stays while their sales are still in the totals.
  const sellers = m.sellers
    .filter(
      (s) =>
        !["removed", "declined"].includes(s.state) ||
        from.of(s.id).tickets ||
        paidTo(s),
    )
    .sort(
      (a, b) =>
        Number(a.state === "removed") - Number(b.state === "removed") ||
        byMoney(a, b),
    );
  const linked = add(m.links.map((l) => from.of(l.id)));
  const sold = add(m.sellers.map((s) => from.of(s.id)));
  const both = add([linked, sold]);
  const all = totals(e).tickets;
  const owed = toCents(
    m.sellers.reduce((n, s) => n + owedTo(s, from.of(s.id)), 0),
  );
  const over = isOver(e);
  const waiting = e.status === "draft" || e.status === "unpublished";
  const take = async (code: string) =>
    toast(
      (await copy(linkTo(e, code)))
        ? "Link copied"
        : "Couldn’t copy. Open the row and copy it there",
    );

  const sheets = (
    <>
      {adding === "link" && posts && (
        <NewLink
          onClose={stop}
          onMade={(id) => {
            stop();
            setLink(id);
          }}
        />
      )}
      {adding === "seller" && runs && (
        <NewSeller
          onClose={stop}
          onMade={({ id, invite }) => {
            keepInvite(id, invite);
            stop();
            setSeller(id);
          }}
        />
      )}
      {link && <LinkSheet key={link} id={link} onClose={() => setLink(null)} />}
      {seller && (
        <SellerSheet
          key={seller}
          id={seller}
          invite={LIVE ? invites[seller] : sampleInvite(e, seller)}
          onInvite={(link) => keepInvite(seller, link)}
          onClose={() => setSeller(null)}
        />
      )}
    </>
  );
  const notLive = waiting && (
    <Notice title="Your event page isn’t up yet">
      You can set everything up now. Links start working when you publish.
    </Notice>
  );

  if (!m.links.length && !m.sellers.length)
    return (
      <Page title="Marketing">
        <Off e={e} />
        {notLive}
        <Empty
          title={
            over ? "No links for this event" : "See what sells your tickets"
          }
          actions={
            !over && (
              <>
                {posts && (
                  <Btn onClick={() => start("link")}>Make a tracking link</Btn>
                )}
                {runs && (
                  <Btn kind="soft" onClick={() => start("seller")}>
                    Invite someone to sell
                  </Btn>
                )}
              </>
            )
          }
        >
          {over
            ? "Nobody made a tracking link or invited anyone to sell for this one."
            : "Post a different link in each place and see which one brings people in. You can also give promoters and hosts a link of their own."}
        </Empty>
        {!over && posts && <AdIds saved={m.ads} />}
        {sheets}
      </Page>
    );
  return (
    <Page title="Marketing">
      <Off e={e} />
      {notLive}
      <div className="ev-two">
        <section className="ev-takings mk-top">
          <div className="top">
            <div>
              <p>
                <b>{num(both.tickets)}</b>
              </p>
              <span>
                {both.tickets === 1 ? "ticket" : "tickets"} came through your
                links and sellers
                {all > 0 && `, ${pct(both.tickets, all)}% of ${num(all)}`}
              </span>
            </div>
          </div>
          <dl>
            <div>
              <dt>Money in, after refunds</dt>
              <dd>{money(both.money, e.currency)}</dd>
            </div>
            {sold.earned > 0 && (
              <div>
                <dt>You owe sellers</dt>
                <dd>{money(owed, e.currency)}</dd>
              </div>
            )}
          </dl>
        </section>
        {all > 0 && (
          <Card title="Where tickets came from">
            <BarList
              label="Tickets by where they came from"
              items={[
                { name: "Straight to your page", value: from.straight },
                { name: "Tracking links", value: linked.tickets },
                { name: "People who sell for you", value: sold.tickets },
                { name: "Guest list", value: from.guestList },
              ].filter((x) => x.value)}
            />
          </Card>
        )}
      </div>

      <section className="ev-gap">
        <Head
          title="Tracking links"
          note="They all open your event page. Post a different one in each place to see which works."
          action={
            !over &&
            posts && (
              <Btn small onClick={() => start("link")}>
                New link
              </Btn>
            )
          }
        />
        <div className="k-card flush">
          <Table
            label="Tracking links"
            rows={links}
            keyOf={(l) => l.id}
            onOpen={(l) => setLink(l.id)}
            empty={
              <p className="k-soft p-6">
                No links yet. Make one for the next thing you post.
              </p>
            }
            columns={[
              {
                head: "Link",
                cell: (l) => (
                  <>
                    <b>{l.name}</b>
                    <small>{l.where}</small>
                  </>
                ),
              },
              { head: "Visits", cell: (l) => num(l.visits), end: true },
              {
                head: "Bought",
                cell: (l) => {
                  const { buyers } = from.of(l.id);
                  return (
                    <span>
                      {share(buyers, l.visits)}
                      <small>{many(buyers, "person", "people")}</small>
                    </span>
                  );
                },
                end: true,
              },
              {
                head: "Tickets",
                cell: (l) => num(from.of(l.id).tickets),
                end: true,
              },
              {
                head: "Money in",
                cell: (l) => money(from.of(l.id).money, e.currency),
                end: true,
              },
              {
                head: "",
                cell: (l) =>
                  l.on ? (
                    <Btn small kind="soft" onClick={() => void take(l.code)}>
                      Copy
                    </Btn>
                  ) : (
                    <Status>Off</Status>
                  ),
                end: true,
              },
            ]}
          />
        </div>
      </section>

      <section className="ev-gap">
        <Head
          title="People who sell for you"
          note="Promoters and hosts get a link of their own. You decide what they earn, and you pay them."
          action={
            !over &&
            runs && (
              <Btn small onClick={() => start("seller")}>
                Invite someone
              </Btn>
            )
          }
        />
        <div className="k-card flush">
          <Table
            label="People who sell for you"
            rows={sellers}
            keyOf={(s) => s.id}
            onOpen={(s) => setSeller(s.id)}
            empty={
              <p className="k-soft p-6">
                Nobody yet. Invite a promoter, or the friend who always brings
                twenty people.
              </p>
            }
            columns={[
              {
                head: "Name",
                cell: (s) => (
                  <>
                    <b>{s.name}</b>
                    <small>
                      {KIND[s.kind]}
                      {s.pay.per !== "none" &&
                        `, ${payWords(s.pay, e.currency)}`}
                    </small>
                  </>
                ),
              },
              { head: "Visits", cell: (s) => num(s.visits), end: true },
              {
                head: "Tickets",
                cell: (s) => num(from.of(s.id).tickets),
                end: true,
              },
              {
                head: "Money in",
                cell: (s) => money(from.of(s.id).money, e.currency),
                end: true,
              },
              {
                head: "Paid",
                cell: (s) =>
                  s.pay.per === "none" && !paidTo(s)
                    ? ""
                    : money(paidTo(s), e.currency),
                end: true,
              },
              {
                head: "Owed",
                cell: (s) => {
                  const n = owedTo(s, from.of(s.id));
                  return n ? (
                    <b>{money(n, e.currency)}</b>
                  ) : (
                    <span className="k-soft">Nothing</span>
                  );
                },
                end: true,
              },
              {
                head: "",
                cell: (s) => {
                  const now =
                    over && s.state === "selling" ? DONE : STATE[s.state];
                  return <Status tone={now.tone}>{now.name}</Status>;
                },
                end: true,
              },
            ]}
          />
        </div>
        {/* TODO(copy): BRDRS to say whether it charges for selling through other people, and how much. */}
        <p className="k-soft text-[15px]">
          What BRDRS charges for this: Price to be confirmed.
        </p>
      </section>

      {!over && posts && <AdIds saved={m.ads} />}
      {sheets}
    </Page>
  );
}
