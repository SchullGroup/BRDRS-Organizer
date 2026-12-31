import { Fragment, useState } from "react";
import { Btn, RowLink, Status, type Tone } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { useAction } from "@/hooks/useAction";
import { Failed, type TripProps } from "./Gate";
import { day, money } from "./lib";
import type { Refund } from "./types";

const LOOK: Record<Refund["state"], [Tone, string]> = {
  coming: ["info", "On its way"],
  hand: ["warn", "For you to give back"],
  short: ["warn", "Waiting for money"],
  stuck: ["bad", "Didn’t go through"],
  sent: ["good", "Sent"],
};
const said = (r: Refund, you?: boolean) =>
  ({
    coming: `Since ${day(r.on)}`,
    hand: you
      ? "This part is in the cash you’re holding, so you can keep it."
      : "This part is in the cash you’re holding, so it comes from you.",
    short: "There isn’t enough in the group wallet. It goes when there is.",
    stuck: `${(r.why ?? "It was sent back").replace(/\.$/, "")}. The money is kept aside.`,
    sent: day(r.on),
  })[r.state];

/** Where each refund has got to, and what the main organiser can do about one that hasn't. */
export function RefundList({
  trip,
  does,
  co,
  refunds,
}: Pick<TripProps, "trip" | "does" | "co"> & { refunds: Refund[] }) {
  const { pending, error, run } = useAction(),
    [on, setOn] = useState("");
  const act = (
    r: Refund,
    doing: Promise<unknown> | undefined,
    done: string,
  ) => {
    setOn(r.id);
    void run(() => Promise.resolve(doing), "Nothing changed. Try again.").then(
      (ok) => ok && toast(done),
    );
  };
  return (
    <>
      {refunds.map((r) => {
        const you = trip.people.find((p) => p.id === r.person)?.you;
        return (
          <Fragment key={r.id}>
            <RowLink
              title={`${money(r.amount, trip.currency)} to ${you ? "you" : r.name}`}
              note={said(r, you)}
              end={<Status tone={LOOK[r.state][0]}>{LOOK[r.state][1]}</Status>}
            />
            {!co && r.state === "hand" && (
              <div className="px-6 pb-4">
                <Btn
                  small
                  busy={pending && on === r.id}
                  onClick={() =>
                    act(r, does.handedBack?.(r.id), "Marked as given back")
                  }
                >
                  {you ? "Mark as done" : "I’ve given it back"}
                </Btn>
              </div>
            )}
            {!co && r.state === "stuck" && (
              <div className="flex flex-wrap gap-2.5 px-6 pb-4">
                <Btn
                  small
                  busy={pending && on === r.id}
                  onClick={() =>
                    act(r, does.retryRefund?.(r.id, false), "Sent again")
                  }
                >
                  Try again
                </Btn>
                <Btn
                  small
                  kind="soft"
                  disabled={pending}
                  onClick={() =>
                    act(
                      r,
                      does.retryRefund?.(r.id, true),
                      "Sent to their BRDRS wallet",
                    )
                  }
                >
                  Send to their BRDRS wallet
                </Btn>
              </div>
            )}
          </Fragment>
        );
      })}
      <Failed>{error}</Failed>
    </>
  );
}
