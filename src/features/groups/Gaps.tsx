import { useState } from "react";
import { Btn, Card, Confirm } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { useAction } from "@/hooks/useAction";
import { Failed, type TripProps } from "./Gate";
import { money, some } from "./lib";
import type { Gap } from "./types";

type How = "SHARE" | "COVER" | "OFFER";
const DONE: Record<How, string> = {
  SHARE: "Everyone has been asked",
  COVER: "It’s been added to your share",
  OFFER: "Their place is open to someone new",
};
const said = (g: Gap) =>
  ({
    open: "Nobody is paying this yet.",
    asked: `Everyone has been asked to pay a bit more. ${g.yes} said yes, ${g.toAnswer} still to answer.`,
    offered: "Their place is open. Whoever takes it pays the share.",
  })[g.state];

/** Shares nobody is paying since someone left, and who could. */
export function Gaps({ trip, does }: Pick<TripProps, "trip" | "does">) {
  const { pending, error, run } = useAction(),
    [mine, setMine] = useState<Gap | null>(null);
  const act = (g: Gap, how: How) =>
    void run(
      async () => does.cover?.(g.id, how),
      "Nothing changed. Try again.",
    ).then((ok) => {
      setMine(null);
      if (ok) toast(DONE[how]);
    });
  if (!trip.gaps?.length) return null;
  return (
    <Card
      title="Money still missing"
      note={`${some(trip.gaps.length, "place")} given up, with some of the share unpaid`}
    >
      <div className="grid gap-6">
        {trip.gaps.map((g) => (
          <div key={g.id}>
            <p className="font-semibold">
              {money(g.amount, trip.currency)} from {g.name}’s place
            </p>
            <p className="k-soft">{said(g)}</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {g.state !== "offered" && (
                <Btn
                  small
                  kind="soft"
                  disabled={pending}
                  onClick={() => act(g, "OFFER")}
                >
                  Offer the place
                </Btn>
              )}
              {g.state !== "asked" && (
                <Btn
                  small
                  kind="soft"
                  disabled={pending}
                  onClick={() => act(g, "SHARE")}
                >
                  Ask everyone to share it
                </Btn>
              )}
              <Btn
                small
                kind="soft"
                disabled={pending}
                onClick={() => setMine(g)}
              >
                I’ll pay it
              </Btn>
            </div>
          </div>
        ))}
      </div>
      <Failed>{error}</Failed>
      <Confirm
        open={!!mine}
        onClose={() => setMine(null)}
        busy={pending}
        title={`Pay ${mine ? money(mine.amount, trip.currency) : ""} more yourself?`}
        action="Add it to my share"
        onConfirm={() => mine && act(mine, "COVER")}
      >
        Your own share goes up by that much. You pay it into the group wallet
        like the rest.
      </Confirm>
    </Card>
  );
}
