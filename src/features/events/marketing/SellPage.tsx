import { useLayoutEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { HandCoins, Link2, Undo2 } from "lucide-react";
import { Confirm, Lines, Outcome, Stats } from "@/kit/kit";
import { toast } from "@/kit/toast";
import {
  copy,
  day,
  many,
  money,
  num,
  useShow,
  useTitle,
  when,
  whereabouts,
} from "../lib";
import { borrow, lend } from "../parts/lend";
import { useEv } from "../parts/useEv";
import { isOver } from "../stats";
import { edit } from "../store";
import { linkTo, marketing, owedTo, paidTo, shownLink, sources } from "./sums";
import type { Pay, Seller } from "./types";
import "../door/door.css";
import "./marketing.css";

/** What someone sees when they open their invite, and every time after: their link and how it's doing. */
export function SellPage() {
  const e = useEv();
  useTitle(`Sell tickets for ${e.name}`);
  const show = useShow();
  // TODO(backend): the link carries a token that says who this is for.
  const asked = useSearchParams()[0].get("for");
  const all = marketing(e).sellers;
  const s =
    all.find((x) => x.id === asked) ??
    (asked
      ? undefined
      : all.find((x) =>
          show === "selling" || show === "paused"
            ? x.state === show
            : x.state === "invited",
        ));
  const [said, setSaid] = useState<"no" | null>(null);
  const [asking, setAsking] = useState(false);
  const known = !!s;
  useLayoutEffect(() => {
    if (asked && !known) borrow(e.id);
  }, [asked, known, e.id]);

  const state: Seller["state"] | undefined =
    said === "no" || show === "declined"
      ? "declined"
      : show === "removed" || show === "paused"
        ? show
        : show === "expired"
          ? undefined
          : s?.state;
  const answer = (yes: boolean) => {
    if (!s) return;
    edit(e.id, (x) => ({
      marketing: {
        ...marketing(x),
        sellers: marketing(x).sellers.map((o) =>
          o.id === s.id
            ? {
                ...o,
                state: yes ? ("selling" as const) : ("declined" as const),
              }
            : o,
        ),
      },
    }));
    lend(e.id);
    setAsking(false);
    if (!yes) setSaid("no");
    scrollTo(0, 0);
  };

  if (!s || !state)
    return (
      <main>
        <Outcome mood="lost" title="This invite doesn’t work">
          Ask {e.host} to send it again. It only takes them a moment.
        </Outcome>
      </main>
    );
  if (state === "declined")
    return (
      <main>
        <Outcome mood="hello" title="Thanks for letting them know">
          We’ve told {e.host}. You can close this page.
        </Outcome>
      </main>
    );
  const came = sources(e).of(s.id);
  const owed = owedTo(s, came);
  if (state === "removed" && !came.tickets)
    return (
      <main>
        <Outcome mood="waiting" title="This invite was cancelled">
          Check with {e.host} if you weren’t expecting this.
        </Outcome>
      </main>
    );

  const c = e.currency;
  const first = s.name.split(" ")[0];
  const earns = (pay: Pay) =>
    pay.per === "ticket"
      ? `${money(pay.amount, c)} for every ticket`
      : `${num(pay.amount)}% of the price of every ticket`;
  const cover = (
    <img
      src={e.page.saved.cover}
      alt=""
      style={{ objectPosition: e.page.saved.focus }}
    />
  );

  if (state === "invited" && isOver(e))
    return (
      <main>
        <Outcome
          mood="waiting"
          title={
            e.status === "cancelled"
              ? `${e.name} was cancelled`
              : `${e.name} has finished`
          }
        >
          There are no more tickets to sell, so this invite has closed.
        </Outcome>
      </main>
    );
  if (state === "invited")
    return (
      <main className="dr-invite">
        {cover}
        <div>
          <h1>Sell tickets for {e.name}?</h1>
          <p className="lead">
            Hi {first}.{" "}
            {s.pay.per === "none"
              ? `${e.host} would like you to share a link of your own, so they can see who you bring.`
              : `${e.host} will pay you ${earns(s.pay)} sold through your link.`}
          </p>
          <dl>
            <div>
              <dt>When</dt>
              <dd>{when(e)}</dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>{whereabouts(e)}</dd>
            </div>
          </dl>
          <ul>
            <li>
              <Link2 aria-hidden />
              You get your own link to share anywhere, and see how many people
              buy from it.
            </li>
            {s.pay.per !== "none" && (
              <>
                <li>
                  <HandCoins aria-hidden />
                  {e.host} pays you, not BRDRS. Agree with them how and when.
                </li>
                <li>
                  <Undo2 aria-hidden />
                  Refunded tickets don’t count.
                </li>
              </>
            )}
          </ul>
          <div className="acts">
            <button
              type="button"
              className="dr-big"
              onClick={() => answer(true)}
            >
              Yes, get my link
            </button>
            <button
              type="button"
              className="dr-big soft"
              onClick={() => setAsking(true)}
            >
              No thanks
            </button>
          </div>
        </div>
        <Confirm
          open={asking}
          onClose={() => setAsking(false)}
          title="Say no to this invite?"
          action="Yes, say no"
          onConfirm={() => answer(false)}
        >
          We’ll tell {e.host}. They can invite you again if you change your
          mind.
        </Confirm>
      </main>
    );

  const on = state === "selling" && !isOver(e);
  const link = linkTo(e, s.code);
  const give = { title: e.name, url: link };
  return (
    <main className="dr-invite mk-mine">
      {cover}
      <div>
        <h1>
          {on
            ? `Your link for ${e.name}`
            : isOver(e)
              ? `How you did for ${e.name}`
              : `You’ve stopped selling for ${e.name}`}
        </h1>
        {on ? (
          <>
            <p className="mk-big">{shownLink(e, s.code)}</p>
            <div className="mk-send">
              <button
                type="button"
                className="dr-big"
                onClick={() =>
                  void copy(link).then((ok) =>
                    toast(
                      ok
                        ? "Link copied"
                        : "Couldn’t copy. Press and hold it instead",
                    ),
                  )
                }
              >
                Copy my link
              </button>
              {navigator.canShare?.(give) && (
                <button
                  type="button"
                  className="dr-big soft"
                  // Closing the share panel isn't a mistake.
                  onClick={() =>
                    void navigator.share(give).catch(() => undefined)
                  }
                >
                  Share
                </button>
              )}
            </div>
          </>
        ) : (
          !isOver(e) && (
            <p className="lead">
              {e.host} {state === "paused" ? "paused" : "stopped"} your link.
              People can still open it, but new sales don’t count for you. Check
              with them if you weren’t expecting this.
            </p>
          )
        )}
        <Stats
          label="How your link is doing"
          items={[
            { label: "Tickets sold", value: num(came.tickets) },
            { label: "Visits", value: num(s.visits) },
            ...(s.pay.per !== "none" || came.earned
              ? [
                  { label: "Owed to you", value: money(owed, c) },
                  { label: "Paid to you", value: money(paidTo(s), c) },
                ]
              : []),
          ]}
        />
        {s.paid.length > 0 && (
          <Lines
            rows={[...s.paid]
              .sort((a, b) => b.on.localeCompare(a.on))
              .map((p) => ({
                label: `Paid ${day(p.on)}`,
                value: money(p.amount, c),
              }))}
          />
        )}
        <p className="lead small">
          {s.pay.per !== "none" &&
            on &&
            `You earn ${earns(s.pay)}. Refunded tickets don’t count. ${e.host} pays you, not BRDRS. `}
          {on && "Open this same page any time to see how you’re doing."}
          {!on &&
            owed > 0 &&
            `${e.host} still owes you for ${many(came.tickets, "ticket")}.`}
        </p>
      </div>
    </main>
  );
}
