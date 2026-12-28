import { useEffect } from "react";
import { Outlet, useParams } from "react-router-dom";
import { Btn, Loading, Outcome, Toasts } from "@/kit/kit";
import { useShow } from "../lib";
import { openEvent, useEvent } from "../store";
import "../events.css";

/** Finds the event for every page about one, and covers the ways that can go wrong. */
export function EventGate() {
  const { eventId } = useParams();
  const e = useEvent(eventId);
  const show = useShow();
  const id = e?.id;
  useEffect(() => {
    if (id) openEvent(id);
  }, [id]);

  if (show === "loading") return <Loading>Getting your event ready</Loading>;
  if (show === "error")
    return (
      <Outcome
        mood="oops"
        title="We couldn't load this event"
        actions={
          <>
            <Btn onClick={() => location.assign(location.pathname)}>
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
  if (show === "not-allowed")
    return (
      <Outcome
        mood="waiting"
        title="This page isn't part of your role"
        actions={<Btn to="/events">All events</Btn>}
      >
        The event's owner chooses who sees what. Ask them to change your role if
        you need this page.
      </Outcome>
    );
  if (!e)
    return (
      <Outcome
        mood="lost"
        title="We can't find that event"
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
