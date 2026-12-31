import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Btn, Loading, Outcome } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { eventPath } from "@/config/navigation";
import { api, ApiError, errorMessage } from "@/services/api/client";
import { useAuth } from "@/stores/auth-context";
import { useTitle } from "../lib";
import { loadList } from "../live/keep";
import { useSaving } from "../live/saving";
import type { Role } from "../types";
import "../events.css";

interface Invite {
  event: string;
  host: string;
  role: Role;
  email: string;
}
const DUTY: Record<Role, string> = {
  owner: "do everything, including payouts and the team",
  manager: "run tickets, orders, guests, the programme and the door",
  marketing: "look after the event page, announcements and links",
  finance: "see sales and payouts, and refund orders",
  door: "scan tickets on the day",
};

/** Where "Join the team" in an invite email lands. They sign in first, because an invite is for one address. */
export function JoinTeam() {
  useTitle("Join the team");
  const token = useSearchParams()[0].get("token") ?? "";
  const go = useNavigate();
  const { user, logout } = useAuth();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [wrong, setWrong] = useState("");
  const { busy, error, run } = useSaving();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let current = true;
    api.post<Invite>("/organiser/team-invites/look", { token }).then(
      (found) => current && setInvite(found),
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
  const again = () => {
    setWrong("");
    setTries(tries + 1);
  };

  if (wrong === "gone")
    return (
      <Outcome
        mood="waiting"
        title="This invite has run out"
        actions={<Btn to="/events">Your events</Btn>}
      >
        Invites work once, for seven days. If you’ve joined already, the event
        is in your list. If not, ask them to send it again.
      </Outcome>
    );
  if (wrong)
    return (
      <Outcome
        mood="oops"
        title="We couldn’t open your invite"
        actions={<Btn onClick={again}>Try again</Btn>}
      >
        {wrong}
      </Outcome>
    );
  if (!invite) return <Loading>Opening your invite</Loading>;
  const mine = user?.email.toLowerCase() === invite.email.toLowerCase();
  return (
    <Outcome
      mood="happy"
      title={`Help run ${invite.event}`}
      actions={
        mine ? (
          <>
            <Btn
              busy={busy}
              onClick={() =>
                run(async () => {
                  const { eventId } = await api.post<{ eventId: string }>(
                    "/organiser/team-invites/accept",
                    { token },
                  );
                  await loadList();
                  go(eventPath(eventId), { replace: true });
                }, "You’re on the team")
              }
            >
              Join the team
            </Btn>
            <Btn kind="soft" to="/events">
              Not now
            </Btn>
          </>
        ) : (
          <Btn onClick={logout}>Sign in with another email</Btn>
        )
      }
    >
      {mine
        ? `${invite.host} would like your help. You’ll be able to ${DUTY[invite.role]}.`
        : `This invite is for ${invite.email}, and you’re signed in as ${user?.email}.`}
      <FormAlert message={error} />
    </Outcome>
  );
}
