import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Avatar,
  Btn,
  Confirm,
  Field,
  Notice,
  Page,
  PickOne,
  RowLink,
  Sheet,
} from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { api } from "@/services/api/client";
import { useAuth } from "@/stores/auth-context";
import { isEmail, many, newId, useTitle } from "../lib";
import { may, mayOpen } from "../live/may";
import { useSaving } from "../live/saving";
import { Head } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import { save, type Change } from "../store";
import type { Mate, Role } from "../types";

const ROLES: Record<Exclude<Role, "door">, { name: string; note: string }> = {
  owner: {
    name: "Owner",
    note: "Everything, including payouts and cancelling the event",
  },
  manager: { name: "Manager", note: "Everything except payouts and the team" },
  marketing: {
    name: "Marketing",
    note: "The page, announcements, promo codes and the survey",
  },
  finance: { name: "Finance", note: "Orders, refunds, sales and payouts" },
};
const CAN: { what: string; who: Role[] }[] = [
  { what: "Edit the event page", who: ["owner", "manager", "marketing"] },
  { what: "Change tickets and costumes", who: ["owner", "manager"] },
  { what: "See attendees and orders", who: ["owner", "manager", "finance"] },
  { what: "Give refunds", who: ["owner", "manager", "finance"] },
  { what: "Send announcements", who: ["owner", "manager", "marketing"] },
  { what: "See sales", who: ["owner", "manager", "marketing", "finance"] },
  { what: "Payouts and bank details", who: ["owner", "finance"] },
  { what: "Publish, postpone or cancel", who: ["owner", "manager"] },
];
const pick = (Object.keys(ROLES) as (keyof typeof ROLES)[]).map((id) => ({
  id,
  title: ROLES[id].name,
  note: ROLES[id].note,
}));

export function Team() {
  const e = useEv();
  const { user } = useAuth();
  const go = useNavigate();
  const { busy, error, run, clear } = useSaving();
  useTitle(`Team, ${e.name}`);
  const { adding, add, close } = useTab(["team"] as const);
  const [open, setOpen] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  /** The role picked for the person who’s open. It counts once it’s saved. */
  const [next, setNext] = useState<keyof typeof ROLES | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<keyof typeof ROLES>("manager");
  const [tried, setTried] = useState(false);
  const mate = e.team.find((m) => m.id === open);
  const owners = e.team.filter(
    (m) => m.role === "owner" && m.state === "active",
  ).length;
  const last = mate?.role === "owner" && owners === 1;
  const isMe = (m?: Mate) =>
    LIVE ? !!m && m.email === user?.email : m?.id === "me";
  const me = isMe(mate);
  const boss = may(e, "team");
  const write = (
    ask: (at: string) => Promise<unknown>,
    team: (now: Mate[]) => Mate[],
    said: string,
  ) => {
    const sample: Change = (x) => ({ team: team(x.team) });
    return run(() => save(e.id, (at) => ask(`${at}/team`), sample), said);
  };
  const shut = () => {
    setOpen(null);
    setRemoving(false);
    clear();
  };
  const badEmail = !isEmail(email)
    ? "Enter their email"
    : e.team.some((m) => m.email.toLowerCase() === email.trim().toLowerCase())
      ? "They’re already on the team"
      : undefined;
  const send = async () => {
    setTried(true);
    showMistake();
    if (!name.trim() || badEmail) return;
    const mate = { name: name.trim(), email: email.trim(), role };
    const ok = await write(
      (team) => api.post(team, mate),
      (now) => [...now, { ...mate, id: newId(), state: "invited" }],
      `Invite sent to ${mate.name}`,
    );
    if (!ok) return;
    setName("");
    setEmail("");
    setTried(false);
    close();
  };
  /** They may have opened somebody else while it was saving. */
  const done = (m: Mate) => setOpen((now) => (now === m.id ? null : now));
  const giveRole = async (m: Mate, to: Exclude<Role, "door">) => {
    const ok = await write(
      (team) => api.patch(`${team}/${m.id}`, { role: to }),
      (now) => now.map((x) => (x.id === m.id ? { ...x, role: to } : x)),
      `${m.name} is now ${to === "owner" ? "an owner" : to === "manager" ? "a manager" : `in ${ROLES[to].name.toLowerCase()}`}`,
    );
    if (ok) done(m);
  };
  const remind = async (m: Mate) => {
    const ok = await write(
      (team) => api.post(`${team}/${m.id}/invite`),
      (now) => now,
      `Invite sent again to ${m.email}`,
    );
    if (ok) done(m);
  };
  const remove = async (m: Mate) => {
    // Gone from their own list too, so there's no event left to fetch.
    if (LIVE && me)
      return void (await run(async () => {
        await api.delete(`/organiser/events/${e.id}/team/${m.id}`);
        go("/events", { replace: true });
      }, "You’ve left the team"));
    const ok = await write(
      (team) => api.delete(`${team}/${m.id}`),
      (now) => now.filter((x) => x.id !== m.id),
      me ? "You’ve left the team" : `${m.name} removed`,
    );
    if (ok) shut();
  };
  const door = e.door.filter((d) => d.state !== "removed").length;
  return (
    <Page
      title="Team and roles"
      intro={`Who can work on ${e.name}, and what they can do.`}
      actions={boss && <Btn onClick={add}>Invite someone</Btn>}
    >
      <div className="ev-rows">
        {e.team.map((m) => (
          <RowLink
            key={m.id}
            onClick={
              boss || (isMe(m) && !m.company)
                ? () => {
                    setNext(null);
                    setOpen(m.id);
                  }
                : undefined
            }
            icon={<Avatar name={m.name} />}
            title={isMe(m) ? `${m.name} (you)` : m.name}
            note={
              <>
                {m.email}
                {m.state === "invited" && (
                  <span className="block text-(--warn)">
                    Invite not answered
                  </span>
                )}
              </>
            }
            end={
              <b className="font-semibold">
                {m.role === "door" ? "Door" : ROLES[m.role].name}
              </b>
            }
          />
        ))}
        <RowLink
          to={mayOpen(e, "check-in") ? eventPath(e.id, "check-in") : undefined}
          title="Door staff"
          note={
            door
              ? `${many(door, "person", "people")}. They only get the scanner`
              : "They only get the scanner"
          }
        />
      </div>
      <Head title="What each role can do" />
      <div className="k-scroll">
        <table className="ev-can">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Task</span>
              </th>
              {pick.map((r) => (
                <th key={r.id} scope="col">
                  {r.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CAN.map((c) => (
              <tr key={c.what}>
                <th scope="row">{c.what}</th>
                {pick.map((r) => (
                  <td
                    key={r.id}
                    data-yes={c.who.includes(r.id) ? "" : undefined}
                  >
                    {c.who.includes(r.id) ? "Yes" : "No"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Sheet
        open={adding}
        onClose={() => {
          close();
          clear();
        }}
        title="Invite someone"
        actions={
          <Btn busy={busy} onClick={send}>
            Send invite
          </Btn>
        }
      >
        <div className="k-form gap-5!">
          <Field
            label="Name"
            value={name}
            onChange={(x) => setName(x.target.value)}
            error={tried && !name.trim() ? "Who are you inviting?" : undefined}
            autoComplete="off"
          />
          <Field
            label="Email"
            type="email"
            value={email}
            onChange={(x) => setEmail(x.target.value)}
            error={tried ? badEmail : undefined}
            autoComplete="off"
          />
          <PickOne label="Role" value={role} onPick={setRole} items={pick} />
          <FormAlert message={error} />
        </div>
      </Sheet>
      <Sheet
        open={!!mate}
        onClose={shut}
        title={mate?.name ?? ""}
        actions={
          mate &&
          !last &&
          !mate.company && (
            <>
              {next && next !== mate.role && (
                <Btn busy={busy} onClick={() => void giveRole(mate, next)}>
                  Save role
                </Btn>
              )}
              {boss &&
                mate.state === "invited" &&
                (!next || next === mate.role) && (
                  <Btn busy={busy} onClick={() => void remind(mate)}>
                    Send invite again
                  </Btn>
                )}
              <Btn kind="ghost" onClick={() => setRemoving(true)}>
                {me ? "Leave this team" : "Remove"}
              </Btn>
            </>
          )
        }
      >
        {mate && (
          <div className="ev-gap">
            {mate.company ? (
              <Notice title={`They run ${e.host}`}>
                So they’re on every event it puts on, and their role can’t be
                changed here.
              </Notice>
            ) : !boss ? (
              <p className="k-soft leading-relaxed">
                {ROLES[mate.role as keyof typeof ROLES].note}. Only an owner can
                change what you do.
              </p>
            ) : last ? (
              <Notice title={me ? "You’re the only owner" : "The only owner"}>
                Make someone else an owner first. Then you can change this role
                or leave.
              </Notice>
            ) : (
              <>
                <PickOne
                  label="Role"
                  value={next ?? (mate.role === "door" ? null : mate.role)}
                  onPick={setNext}
                  items={pick}
                />
                {next === "owner" && mate.role !== "owner" && (
                  <Notice tone="warn" title="An owner can do what you can">
                    They’ll see your bank details, and they can cancel the event
                    or take you off the team.
                  </Notice>
                )}
              </>
            )}
            {!removing && <FormAlert message={error} />}
          </div>
        )}
        <Confirm
          open={removing}
          onClose={() => setRemoving(false)}
          title={me ? "Leave this team?" : `Remove ${mate?.name}?`}
          action={me ? "Leave" : "Remove"}
          danger
          busy={busy}
          onConfirm={() => mate && void remove(mate)}
        >
          {me
            ? "You won’t be able to open this event any more. An owner can invite you back."
            : "They lose access straight away. Anything they made stays."}
          <FormAlert message={error} />
        </Confirm>
      </Sheet>
    </Page>
  );
}
