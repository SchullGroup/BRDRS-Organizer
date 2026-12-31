import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { Btn, Loading, Outcome, Toasts } from "@/kit/kit";
import { eventPath } from "@/config/navigation";
import { useShow } from "../lib";
import { useOpen } from "../live/keep";
import { may, mayOpen } from "../live/may";
import { openEvent, useEvent } from "../store";
import "../events.css";

/** Finds the event for every page about one, and covers the ways that can go wrong. */
export function EventGate() {
  const { eventId } = useParams();
  const { pathname } = useLocation();
  const section = pathname.split("/")[3] ?? "";
  const e = useEvent(eventId);
  const { going, again } = useOpen(eventId, section);
  const asked = useShow();
  const show = asked ?? going;
  const id = e?.id;
  useEffect(() => {
    if (id) openEvent(id);
  }, [id]);

  if (show === "loading") return <Loading>Getting your event ready</Loading>;
  // Payouts has a "?show=failed" of its own.
  if (show === "error" || (!asked && going === "failed"))
    return (
      <Outcome
        mood="oops"
        title="We couldn’t load this event"
        actions={
          <>
            <Btn
              onClick={() =>
                asked ? location.assign(location.pathname) : again()
              }
            >
              Try again
            </Btn>
            <Btn kind="soft" to="/events">
              All events
            </Btn>
          </>
        }
      >
        Your event is safe. Check your connection, then try again.
      </Outcome>
    );
  // Door staff have one page, so take them to it.
  if (e && !section && !mayOpen(e, "") && may(e, "door"))
    return <Navigate to={eventPath(e.id, "scan")} replace />;
  if (
    show === "not-allowed" ||
    show === "refused" ||
    (e && !e.brief && !mayOpen(e, section))
  )
    return (
      <Outcome
        mood="waiting"
        title="This page isn’t part of your role"
        actions={<Btn to="/events">All events</Btn>}
      >
        The event’s owner chooses who sees what. Ask them to change your role if
        you need this page.
      </Outcome>
    );
  if (!e)
    return (
      <Outcome
        mood="lost"
        title="We can’t find that event"
        actions={
          <>
            <Btn to="/events">All events</Btn>
            <Btn kind="soft" to="/events/new">
              Create an event
            </Btn>
          </>
        }
      >
        It may have been deleted, or the link has a typo.
      </Outcome>
    );
  return <Outlet context={e} />;
}

/** The same, for full-screen pages that don't have the menu around them. */
export const BareGate = () => (
  <div className="ev-bare">
    <EventGate />
    <Toasts />
  </div>
);
