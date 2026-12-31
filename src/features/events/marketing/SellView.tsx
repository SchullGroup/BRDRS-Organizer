import { useState } from "react";
import { HandCoins, Link2, Undo2 } from "lucide-react";
import { Confirm, Lines, Outcome, Stats } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { LIVE } from "@/config/env";
import { FormAlert } from "@/components/ui/FormAlert";
import { copy, day, many, money, num, when, whereabouts } from "../lib";
import { PHOTOS } from "../media";
import type { Currency, Ev } from "../types";
import { linkTo, paidTo, shownLink } from "./sums";
import type { Came, Pay, Seller } from "./types";
import "../door/door.css";
import "./marketing.css";

/** All a seller may know about the event they sell for, and how their own link is doing. */
export interface Offer extends Pick<
  Seller,
  "name" | "state" | "pay" | "code" | "visits" | "paid"
> {
  came: Came;
  owed: number;
  currency: Currency;
  event: Pick<
    Ev,
    | "id"
    | "slug"
    | "name"
    | "host"
    | "status"
    | "start"
    | "end"
    | "venue"
    | "city"
  > & { cover: string; focus: string; over: boolean };
}

/** What someone sees when they open their invite, and every time after: their link and how it's doing. */
export function SellView({
  offer,
  onAnswer,
  busy,
  error = "",
}: {
  offer: Offer;
  onAnswer: (yes: boolean) => unknown;
  busy?: boolean;
  error?: string;
}) {
  const [asking, setAsking] = useState(false);
  const { event: e, state, came, owed } = offer;
  if (state === "declined")
    return (
      <main>
        <Outcome mood="hello" title="Thanks for letting them know">
          We’ve told {e.host}. You can close this page.
        </Outcome>
      </main>
    );
  if (state === "removed" && !came.tickets)
    return (
      <main>
        <Outcome mood="waiting" title="This invite was cancelled">
          Check with {e.host} if you weren’t expecting this.
        </Outcome>
      </main>
    );

  const c = offer.currency;
  const first = offer.name.split(" ")[0];
  const earns = (pay: Pay) =>
    pay.per === "ticket"
      ? `${money(pay.amount, c)} for every ticket`
      : `${num(pay.amount)}% of the price of every ticket`;
  const cover = (
    <img
      src={e.cover || PHOTOS.dj}
      alt=""
      style={{ objectPosition: e.focus }}
    />
  );

  if (state === "invited" && e.over)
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
            {offer.pay.per === "none"
              ? `${e.host} would like you to share a link of your own, so they can see who you bring.`
              : `${e.host} will pay you ${earns(offer.pay)} sold through your link.`}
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
            {offer.pay.per !== "none" && (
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
              disabled={busy}
              onClick={() => void onAnswer(true)}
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
          {!asking && <FormAlert message={error} />}
        </div>
        <Confirm
          open={asking}
          onClose={() => setAsking(false)}
          title="Say no to this invite?"
          action="Yes, say no"
          busy={busy}
          onConfirm={() => void onAnswer(false)}
        >
          We’ll tell {e.host}. They can invite you again if you change your
          mind.
          <FormAlert message={error} />
        </Confirm>
      </main>
    );

  const on = state === "selling" && !e.over;
  // They can say yes before the event page is up, when there's nothing to send people to.
  const ready = !LIVE || (!!e.slug && e.status !== "unpublished");
  const link = linkTo(e, offer.code);
  const give = { title: e.name, url: link };
  return (
    <main className="dr-invite mk-mine">
      {cover}
      <div>
        <h1>
          {on
            ? `Your link for ${e.name}`
            : e.over
              ? `How you did for ${e.name}`
              : `You’ve stopped selling for ${e.name}`}
        </h1>
        {on && !ready ? (
          <p className="lead">
            {e.name} isn’t on sale yet. Open this same page again once it is,
            and your link will be here to copy.
          </p>
        ) : on ? (
          <>
            <p className="mk-big">{shownLink(e, offer.code)}</p>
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
          !e.over && (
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
            { label: "Visits", value: num(offer.visits) },
            ...(offer.pay.per !== "none" || came.earned
              ? [
                  { label: "Owed to you", value: money(owed, c) },
                  { label: "Paid to you", value: money(paidTo(offer), c) },
                ]
              : []),
          ]}
        />
        {offer.paid.length > 0 && (
          <Lines
            rows={[...offer.paid]
              .sort((a, b) => b.on.localeCompare(a.on))
              .map((p) => ({
                label: `Paid ${day(p.on)}`,
                value: money(p.amount, c),
              }))}
          />
        )}
        <p className="lead small">
          {offer.pay.per !== "none" &&
            on &&
            `You earn ${earns(offer.pay)}. Refunded tickets don’t count. ${e.host} pays you, not BRDRS. `}
          {on &&
            ready &&
            "Open this same page any time to see how you’re doing."}
          {!on &&
            owed > 0 &&
            `${e.host} still owes you for ${many(came.tickets, "ticket")}.`}
        </p>
      </div>
    </main>
  );
}
