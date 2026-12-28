import type { ReactNode } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { tripPath } from "@/config/navigation";
import { Btn, Loading, Notice, Outcome } from "@/kit/kit";
import { useGroupTrip } from "./store";
import type { GroupTrip } from "./types";
import "./groups.css";

export interface TripProps {
  trip: GroupTrip;
  at: string;
  show: string | null;
  /** The person signed in helps with this trip but isn't its main organiser. `?as=co` shows it. */ co: boolean;
  /** An address on this trip, keeping the state it's shown in. */ path: (
    section?: string,
  ) => string;
}
/** Finds the trip in the address, or says why it can't. */
export function TripGate({
  children,
}: {
  children: (p: TripProps) => ReactNode;
}) {
  const { tripId = "" } = useParams(),
    { trip, key, show, keep } = useGroupTrip(tripId),
    [q] = useSearchParams();
  if (show === "loading") return <Loading>Getting your trip</Loading>;
  if (!trip || show === "missing")
    return (
      <Outcome
        mood="lost"
        title="We couldn’t find that trip"
        actions={<Btn to="/trips">See my trips</Btn>}
      >
        It may have been deleted, or you may no longer be helping to run it.
      </Outcome>
    );
  return children({
    trip,
    at: key,
    show,
    co:
      q.get("as") === "co" ||
      trip.people.some((p) => p.you && p.role !== "organiser"),
    path: (section = "") => tripPath(trip.id, section) + (section ? keep : ""),
  });
}
/** Something only the main organiser can do. */
export function NotYours({
  trip,
  path,
  what,
  children,
}: Pick<TripProps, "trip" | "path"> & { what: string; children: ReactNode }) {
  return (
    <Notice
      tone="warn"
      title={`Only ${trip.people.find((p) => p.role === "organiser")?.name ?? "the main organiser"} can ${what}`}
      actions={
        <Btn small to={path("messages")}>
          Message them
        </Btn>
      }
    >
      {children}
    </Notice>
  );
}
