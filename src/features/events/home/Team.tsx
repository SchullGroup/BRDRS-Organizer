import { useState } from "react";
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
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { isEmail, many, newId, useTitle } from "../lib";
import { Head } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import { edit } from "../store";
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
  const me = mate?.id === "me";
  const put = (id: string, change: Partial<Mate>) =>
    edit(e.id, (x) => ({
      team: x.team.map((m) => (m.id === id ? { ...m, ...change } : m)),
    }));
  const badEmail = !isEmail(email)
    ? "Enter their email"
    : e.team.some((m) => m.email.toLowerCase() === email.trim().toLowerCase())
      ? "They’re already on the team"
      : undefined;
  const send = () => {
    setTried(true);
    showMistake();
    if (!name.trim() || badEmail) return;
    edit(e.id, (x) => ({
      team: [
        ...x.team,
        {
          id: newId(),
          name: name.trim(),
          email: email.trim(),
          role,
          state: "invited",
        },
      ],
    }));
    toast(`Invite sent to ${name.trim()}`);
    setName("");
    setEmail("");
    setTried(false);
    close();
  };
  const door = e.door.filter((d) => d.state !== "removed").length;
  return (
    <Page
      title="Team and roles"
      intro={`Who can work on ${e.name}, and what they can do.`}
      actions={<Btn onClick={add}>Invite someone</Btn>}
    >
      <div className="ev-rows">
        {e.team.map((m) => (
          <RowLink
            key={m.id}
            onClick={() => {
              setNext(null);
              setOpen(m.id);
            }}
            icon={<Avatar name={m.name} />}
            title={m.id === "me" ? `${m.name} (you)` : m.name}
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
          to={eventPath(e.id, "check-in")}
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
        onClose={close}
        title="Invite someone"
        actions={<Btn onClick={send}>Send invite</Btn>}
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
        </div>
      </Sheet>
      <Sheet
        open={!!mate}
        onClose={() => {
          setOpen(null);
          setRemoving(false);
        }}
        title={mate?.name ?? ""}
        actions={
          mate &&
          !last && (
            <>
              {next && next !== mate.role && (
                <Btn
                  onClick={() => {
                    put(mate.id, { role: next });
                    toast(
                      `${mate.name} is now ${next === "owner" ? "an owner" : next === "manager" ? "a manager" : `in ${ROLES[next].name.toLowerCase()}`}`,
                    );
                    setOpen(null);
                  }}
                >
                  Save role
                </Btn>
              )}
              {mate.state === "invited" && (!next || next === mate.role) && (
                <Btn
                  onClick={() => {
                    toast(`Invite sent again to ${mate.email}`);
                    setOpen(null);
                  }}
                >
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
            {last ? (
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
          </div>
        )}
        <Confirm
          open={removing}
          onClose={() => setRemoving(false)}
          title={me ? "Leave this team?" : `Remove ${mate?.name}?`}
          action={me ? "Leave" : "Remove"}
          danger
          onConfirm={() => {
            edit(e.id, (x) => ({
              team: x.team.filter((m) => m.id !== mate?.id),
            }));
            toast(me ? "You’ve left the team" : `${mate?.name} removed`);
            setRemoving(false);
            setOpen(null);
          }}
        >
          {me
            ? "You won’t be able to open this event any more. An owner can invite you back."
            : "They lose access straight away. Anything they made stays."}
        </Confirm>
      </Sheet>
    </Page>
  );
}
