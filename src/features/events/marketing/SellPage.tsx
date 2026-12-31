import { useEffect, useLayoutEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LIVE } from "@/config/env";
import { Btn, Loading, Outcome, Toasts } from "@/kit/kit";
import { api, ApiError, errorMessage } from "@/services/api/client";
import { useShow, useTitle } from "../lib";
import { useSaving } from "../live/saving";
import { borrow, lend } from "../parts/lend";
import { useEv } from "../parts/useEv";
import { isOver } from "../stats";
import { edit } from "../store";
import { SellView, type Offer } from "./SellView";
import { marketing, owedTo, sources } from "./sums";
import type { Seller } from "./types";
import "../events.css";

const NoInvite = ({ host }: { host: string }) => (
  <main>
    <Outcome mood="lost" title="This invite doesn’t work">
      Ask {host} to send it again. It only takes them a moment.
    </Outcome>
  </main>
);

/** The address carries a token that says who it's for. It opens nothing else of the event's. */
function RealSell() {
  const token = useSearchParams()[0].get("for") ?? "";
  const [offer, setOffer] = useState<Offer | null>(null);
  const [wrong, setWrong] = useState("");
  const [tries, setTries] = useState(0);
  const { busy, error, run } = useSaving();
  useTitle(offer ? `Sell tickets for ${offer.event.name}` : "Sell tickets");
  useEffect(() => {
    let current = true;
    api.post<Offer>("/live-events/sell/look", { token }, { auth: false }).then(
      (found) => current && setOffer(found),
      (e: unknown) =>
        current &&
        setWrong(
          e instanceof ApiError && [400, 404].includes(e.status)
            ? "gone"
            : errorMessage(e, "Check your connection, then try again."),
        ),
    );
    return () => {
      current = false;
    };
  }, [token, tries]);

  if (wrong === "gone") return <NoInvite host="whoever sent it" />;
  if (wrong)
    return (
      <main>
        <Outcome
          mood="oops"
          title="We couldn’t open your page"
          actions={
            <Btn
              onClick={() => {
                setWrong("");
                setTries(tries + 1);
              }}
            >
              Try again
            </Btn>
          }
        >
          {wrong}
        </Outcome>
      </main>
    );
  if (!offer) return <Loading>Opening your page</Loading>;
  return (
    <SellView
      offer={offer}
      busy={busy}
      error={error}
      onAnswer={(yes) =>
        run(async () => {
          setOffer(
            await api.post<Offer>(
              "/live-events/sell/answer",
              { token, yes },
              { auth: false },
            ),
          );
          scrollTo(0, 0);
        })
      }
    />
  );
}

function SampleSell() {
  const e = useEv();
  useTitle(`Sell tickets for ${e.name}`);
  const show = useShow();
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
  const [saidNo, setSaidNo] = useState(false);
  const known = !!s;
  useLayoutEffect(() => {
    if (asked && !known) borrow(e.id);
  }, [asked, known, e.id]);

  const state: Seller["state"] | undefined =
    saidNo || show === "declined"
      ? "declined"
      : show === "removed" || show === "paused"
        ? show
        : show === "expired"
          ? undefined
          : s?.state;
  if (!s || !state) return <NoInvite host={e.host} />;
  const answer = (yes: boolean) => {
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
    if (!yes) setSaidNo(true);
    scrollTo(0, 0);
  };
  const came = sources(e).of(s.id);
  const { cover, focus } = e.page.saved;
  return (
    <SellView
      offer={{
        ...s,
        state,
        came,
        owed: owedTo(s, came),
        currency: e.currency,
        event: { ...e, cover, focus, over: isOver(e) },
      }}
      onAnswer={answer}
    />
  );
}

/** Where a seller's own address lands. Connected, it stands alone, so it brings what the gate would have. */
export const SellPage = () =>
  LIVE ? (
    <div className="ev-bare">
      <RealSell />
      <Toasts />
    </div>
  ) : (
    <SampleSell />
  );
