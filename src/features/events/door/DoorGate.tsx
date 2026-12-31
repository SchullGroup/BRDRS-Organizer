import {
  Outlet,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Btn, Outcome, Toasts } from "@/kit/kit";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { useAuth } from "@/stores/auth-context";
import { BareGate } from "../parts/Gate";
import { heldFor } from "./pass";
import "../events.css";

/**
 * Around the three pages door staff open. They have no account and never get the organiser's own event, only what their
 * link, PIN or pass brings back. The event's team open the scanner signed in, so theirs goes through the usual gate.
 */
export function DoorGate() {
  const { eventId = "" } = useParams();
  const { user } = useAuth();
  const scanning = useLocation().pathname.endsWith("/scan");
  const byPass = useSearchParams()[0].has("pass") || !user;
  if (!LIVE || (scanning && !byPass)) return <BareGate />;
  return (
    <div className="ev-bare">
      {scanning && !heldFor(eventId) ? (
        <main>
          <Outcome
            mood="waiting"
            title="This phone isn’t on the door yet"
            actions={
              <>
                <Btn to={eventPath(eventId, "pin")}>Type a PIN</Btn>
                <Btn kind="soft" to={eventPath(eventId)}>
                  Sign in
                </Btn>
              </>
            }
          >
            Open the link you were texted, or type the PIN you were given. If
            you’re on the event’s team, sign in.
          </Outcome>
        </main>
      ) : (
        <Outlet />
      )}
      <Toasts />
    </div>
  );
}
