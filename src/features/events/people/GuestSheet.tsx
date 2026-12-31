import { useState } from "react";
import { Btn, Field, Lines, Notice, Sheet } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { clock, day, shortDay } from "../lib";
import { useSaving } from "../live/saving";
import { useGet } from "../live/useGet";
import { QR } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { guestName, isOver, tierName } from "../stats";
import type { Guest } from "../types";
import {
  guestAt,
  moveTicket,
  nameGuest,
  sendAgain,
  type Note,
} from "./actions";
import { Notes } from "./Notes";
import { isAddress } from "./parse";
import { RefundSheet } from "./RefundSheet";

type Doing = "look" | "edit" | "transfer" | "refund";

export function GuestSheet({
  guest: g,
  onClose,
}: {
  guest: Guest;
  onClose: () => void;
}) {
  const e = useEv();
  const order = e.orders.find((o) => o.ref === g.order);
  const [doing, setDoing] = useState<Doing>("look");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useSaving();
  const where = guestAt(e, g.code);
  const { got: more, again } = useGet<{ notes: Note[] }>(LIVE ? where : null);
  // A real ticket's email only changes by moving the ticket, which gives it a new code.
  const naming = LIVE && doing === "edit";
  const visits = Object.entries(g.in);
  const group = e.tiers.find((t) => t.id === g.tier)?.people ?? 1;
  const live = g.state === "valid" && !isOver(e);
  const bad = {
    name: !name.trim() ? "Who is it for?" : undefined,
    email: naming
      ? undefined
      : !isAddress(email)
        ? "Enter their email"
        : doing === "transfer" &&
            email.trim().toLowerCase() === g.email.toLowerCase()
          ? "This person already has the ticket"
          : undefined,
  };
  const start = (d: Doing) => {
    setTried(false);
    setName(d === "edit" ? (g.name ?? "") : "");
    setEmail(d === "edit" ? g.email : "");
    setDoing(d);
  };
  const save = async () => {
    setTried(true);
    showMistake();
    if (bad.name || bad.email) return;
    const to = { name: name.trim(), email: email.trim() };
    if (doing === "edit") {
      if (
        await run(
          () => nameGuest(e, g.code, to.name, to.email),
          LIVE ? "Name saved" : "Details saved",
        )
      )
        setDoing("look");
    } else if (
      await run(() => moveTicket(e, g, to), `Ticket moved to ${to.name}`)
    )
      onClose();
  };

  if (doing === "refund" && order)
    return <RefundSheet order={order} first={g.code} onClose={onClose} />;
  if (doing !== "look")
    return (
      <Sheet
        open
        onClose={onClose}
        side
        title={
          naming
            ? "Name on the ticket"
            : doing === "edit"
              ? "Change details"
              : "Move to someone else"
        }
        actions={
          <>
            <Btn busy={busy} onClick={save}>
              {doing === "edit" ? "Save" : "Move ticket"}
            </Btn>
            <Btn kind="soft" onClick={() => setDoing("look")}>
              Back
            </Btn>
          </>
        }
      >
        <div className="k-form gap-5!">
          {doing === "transfer" && (
            <p className="k-soft leading-relaxed">
              They get a new code by email. The one {g.name ?? "the buyer"} has
              now stops working.
            </p>
          )}
          <Field
            label="Name"
            value={name}
            maxLength={80}
            onChange={(x) => setName(x.target.value)}
            error={tried ? bad.name : undefined}
            autoComplete="off"
          />
          {!naming && (
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={(x) => setEmail(x.target.value)}
              error={tried ? bad.email : undefined}
              autoComplete="off"
            />
          )}
          <FormAlert message={error} />
        </div>
      </Sheet>
    );
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={guestName(g)}
      actions={
        live && (
          <>
            <Btn
              busy={busy}
              onClick={async () => {
                if (
                  await run(
                    () => sendAgain(where),
                    `Ticket sent again to ${g.email}`,
                  )
                )
                  onClose();
              }}
            >
              Send ticket again
            </Btn>
            <Btn kind="soft" onClick={() => start("edit")}>
              {!g.name ? "Add a name" : LIVE ? "Change name" : "Change details"}
            </Btn>
            <Btn kind="soft" onClick={() => start("transfer")}>
              Move to someone else
            </Btn>
            {order && (
              <Btn kind="ghost" onClick={() => setDoing("refund")}>
                {g.free ? "Cancel ticket" : "Refund"}
              </Btn>
            )}
          </>
        )
      }
    >
      <div className="ev-gap">
        <FormAlert message={error} />
        <div
          className="ev-pass"
          data-off={g.state === "refunded" ? "" : undefined}
        >
          {/* The pattern is only a drawing, so a real ticket shows its code and nothing that looks like it would scan. */}
          {!LIVE && <QR seed={g.code} label={`Ticket code ${g.code}`} />}
          <div>
            <b>{tierName(e, g.tier)}</b>
            <span>{g.code}</span>
          </div>
        </div>
        {g.state === "refunded" && (
          <Notice tone="bad" title={order?.free ? "Cancelled" : "Refunded"}>
            This code no longer opens the door.
          </Notice>
        )}
        <Lines
          rows={[
            { label: "Email", value: g.email },
            ...(group > 1
              ? [
                  {
                    label: "Ticket type",
                    value: `One ticket for ${group} people`,
                  },
                ]
              : []),
            {
              label: "Order",
              value: (
                <Btn
                  kind="ghost"
                  small
                  to={eventPath(e.id, `orders?order=${g.order}`)}
                >
                  {g.order}
                </Btn>
              ),
            },
            {
              label: (g.gift ?? g.free) ? "Put on the guest list" : "Bought",
              value: order
                ? `${shortDay(order.at)}, ${clock(order.at.slice(11, 16))}`
                : "",
            },
            ...(order && order.email !== g.email
              ? [{ label: "Bought by", value: order.buyer }]
              : []),
            ...(g.movedFrom
              ? [{ label: "Moved from", value: g.movedFrom }]
              : []),
            ...(visits.length
              ? visits.map(([d, v]) => ({
                  label: `Came in ${day(d)}`,
                  value: `${clock(v.at)}, ${v.gate}`,
                }))
              : [{ label: "Checked in", value: "Not yet" }]),
          ]}
        />
        {more && <Notes notes={more.notes} at={where} again={again} />}
      </div>
    </Sheet>
  );
}
