import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { tripPath } from "@/config/navigation";
import { Btn, Loading, Notice, Outcome, Page } from "@/kit/kit";
import { ApiError, errorMessage } from "@/services/api/client";
import { seesMoney } from "@/lib/trip-stats";
import { useTrips } from "@/stores/trips-context";
import { realActions, sampleActions, type Actions } from "./actions";
import { fromTrip } from "./service";
import { isSample, loadPayments, usePayments, useSampleTrip } from "./store";
import type { GroupTrip } from "./types";
import "./groups.css";

export interface TripProps {
  trip: GroupTrip;
  /** Different for each trip, and for each state of a sample. */
  at: string;
  show: string | null;
  /** The person signed in helps with this trip but isn't its main organiser. `?as=co` shows it. */ co: boolean;
  /** They help, and weren't given the money to look after. */ blind?: boolean;
  /** An address on this trip, keeping the state it's shown in. */ path: (
    section?: string,
  ) => string;
  does: Actions;
}
type Children = (p: TripProps) => ReactNode;

/** Finds the trip in the address, or says why it can't. */
export function TripGate({
  children,
  draft,
}: {
  children: Children;
  /** The page works on a trip that hasn't been published. */
  draft?: boolean;
}) {
  const { tripId = "" } = useParams(),
    [q] = useSearchParams();
  return isSample(q) ? (
    <SampleGate id={tripId}>{children}</SampleGate>
  ) : (
    <RealGate key={tripId} id={tripId} draft={draft}>
      {children}
    </RealGate>
  );
}
const Missing = () => (
  <Outcome
    mood="lost"
    title="We couldn’t find that trip"
    actions={<Btn to="/trips">See my trips</Btn>}
  >
    It may have been deleted, or you may no longer be helping to run it.
  </Outcome>
);
const isMissing = (error: unknown) =>
  error instanceof ApiError && [400, 403, 404].includes(error.status);

function RealGate({
  id,
  draft,
  children,
}: {
  id: string;
  draft?: boolean;
  children: Children;
}) {
  const app = useTrips(),
    { getTrip, loadTrip, loadChat, selectTrip } = app,
    loaded = getTrip(id),
    payments = usePayments(id),
    [show] = useSearchParams(),
    [error, setError] = useState<unknown>(null);
  const load = useCallback(() => {
    setError(null);
    Promise.all([loadTrip(id), loadPayments(id)]).then(
      // Only to see whether a thank-you has gone out, so it can fail quietly.
      () => loadChat(id).catch(() => {}),
      setError,
    );
  }, [id, loadTrip, loadChat]);
  useEffect(() => {
    let current = true;
    void Promise.resolve().then(() => current && load());
    return () => {
      current = false;
    };
  }, [load]);
  const found = loaded?.id;
  useEffect(() => {
    if (found) selectTrip(found);
  }, [found, selectTrip]);
  const trip = useMemo(
    () =>
      loaded && payments !== undefined ? fromTrip(loaded, payments) : undefined,
    [loaded, payments],
  );
  if (error && isMissing(error)) return <Missing />;
  if (error && !trip)
    return (
      <Outcome
        mood="oops"
        title="We couldn’t load this trip"
        actions={<Btn onClick={load}>Try again</Btn>}
      >
        {errorMessage(error, "Something went wrong on our side.")}
      </Outcome>
    );
  if (!loaded || !trip) return <Loading>Getting your trip</Loading>;
  if (loaded.status === "draft" && !draft)
    return (
      <Page narrow title={trip.name} back={{ to: "/trips", label: "My trips" }}>
        <Notice
          title="This trip is still a draft"
          actions={
            <Btn small to={tripPath(id, "edit")}>
              Finish the draft
            </Btn>
          }
        >
          Nobody can join or pay until you publish it.
        </Notice>
      </Page>
    );
  return children({
    trip,
    at: id,
    show: show.get("show"),
    co: loaded.myRole !== "organizer",
    blind: !seesMoney(loaded),
    path: (section = "") => tripPath(id, section),
    does: realActions(loaded, app),
  });
}

function SampleGate({ id, children }: { id: string; children: Children }) {
  const { trip, key } = useSampleTrip(id),
    [q] = useSearchParams(),
    show = q.get("show"),
    keep = q.toString();
  if (show === "loading") return <Loading>Getting your trip</Loading>;
  if (!trip || show === "missing") return <Missing />;
  return children({
    trip,
    at: key,
    show,
    co: q.get("as") === "co",
    path: (section = "") =>
      tripPath(trip.id, section) +
      (section && show && show !== "made" && keep ? `?show=${show}` : ""),
    does: sampleActions(key),
  });
}

/** Shown to a helper who wasn't given the money to look after. */
export function MoneyOff({
  boss,
  to,
  children,
}: {
  /** Who runs the trip. */
  boss?: string;
  /** This trip's messages. */
  to: string;
  children?: ReactNode;
}) {
  return (
    <Notice
      title="You don’t look after the money on this trip"
      actions={
        <Btn small to={to}>
          Message {boss?.split(" ")[0] ?? "the organiser"}
        </Btn>
      }
    >
      {children} {boss ?? "The main organiser"} can switch it on for you.
    </Notice>
  );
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
/** Why something wasn't saved, beside the button that tried. */
export const Failed = ({ children }: { children: string }) =>
  children ? (
    <Notice tone="bad" title="That didn’t work">
      {children}
    </Notice>
  ) : null;
