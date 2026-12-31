import { Check, CircleAlert, Clock } from "lucide-react";
import { LIVE } from "@/config/env";
import { day, first, money, standing, toCome, waiting } from "./lib";
import type { GroupTrip, Person } from "./types";

/** Everyone on the trip, each filling up as their money comes in. */
export const Strip = ({
  trip,
  people,
  onOpen,
}: {
  trip: GroupTrip;
  people: Person[];
  onOpen: (id: string) => void;
}) => (
  <div className="groups-strip" role="group" aria-label="Who has paid">
    {people.map((p) => {
      const s = standing(p),
        part = p.share ? p.paid / p.share : 1,
        sent = part + (p.share ? waiting(p) / p.share : 0),
        late = s === "late" || s === "returned",
        next = toCome(p)[0];
      const note = !p.share
        ? "Not paying"
        : s === "paid"
          ? "Paid"
          : s === "waiting"
            ? LIVE
              ? "By bank"
              : "On its way"
            : s === "returned"
              ? "Sent back"
              : late
                ? "Late"
                : next
                  ? day(next.on).split(" ").slice(1).join(" ")
                  : "";
      return (
        <button
          key={p.id}
          type="button"
          onClick={() => onOpen(p.id)}
          aria-label={`${first(p)}: ${money(p.paid, trip.currency)} of ${money(p.share, trip.currency)}. ${note}`}
          data-full={part >= 1 ? "" : undefined}
          data-some={part >= 0.25 ? "" : undefined}
          data-late={late ? "" : undefined}
          data-way={s === "waiting" ? "" : undefined}
        >
          <span className="col">
            {sent > part && (
              <i className="way" style={{ ["--p" as string]: sent }} />
            )}
            <i style={{ ["--p" as string]: part }} />
            <b>
              {p.name
                .split(" ")
                .map((w) => w[0])
                .join("")}
            </b>
            {part >= 1 ? (
              <Check aria-hidden />
            ) : late ? (
              <CircleAlert aria-hidden />
            ) : s === "waiting" ? (
              <Clock aria-hidden />
            ) : null}
          </span>
          <span className="who">
            {first(p)}
            <small>{note}</small>
          </span>
        </button>
      );
    })}
  </div>
);
