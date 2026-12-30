import { useState } from "react";
import { Btn, Field, Lines, Notice, Sheet } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { clock, day, isEmail, shortDay } from "../lib";
import { QR } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { guestName, isOver, tierName } from "../stats";
import { editGuest, makeCode } from "../store";
import type { Guest, Order } from "../types";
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
  const order = e.orders.find((o) => o.ref === g.order) as Order;
  const [doing, setDoing] = useState<Doing>("look");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [tried, setTried] = useState(false);
  const visits = Object.entries(g.in);
  const group = e.tiers.find((t) => t.id === g.tier)?.people ?? 1;
  const live = g.state === "valid" && !isOver(e);
  const bad = {
    name: !name.trim() ? "Who is it for?" : undefined,
    email: !isEmail(email)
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
  const save = () => {
    setTried(true);
    showMistake();
    if (bad.name || bad.email) return;
    if (doing === "edit") {
      editGuest(e.id, g.code, { name: name.trim(), email: email.trim() });
      toast("Details saved");
      return setDoing("look");
    }
    editGuest(e.id, g.code, {
      name: name.trim(),
      email: email.trim(),
      code: makeCode(e),
      movedFrom: guestName(g),
    });
    toast(`Ticket moved to ${name.trim()}`);
    onClose();
  };

  if (doing === "refund")
    return <RefundSheet order={order} first={g.code} onClose={onClose} />;
  if (doing !== "look")
    return (
      <Sheet
        open
        onClose={onClose}
        side
        title={doing === "edit" ? "Change details" : "Move to someone else"}
        actions={
          <>
            <Btn onClick={save}>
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
            onChange={(x) => setName(x.target.value)}
            error={tried ? bad.name : undefined}
            autoComplete="off"
          />
          <Field
            label="Email"
            type="email"
            value={email}
            onChange={(x) => setEmail(x.target.value)}
            error={tried ? bad.email : undefined}
            autoComplete="off"
          />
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
              onClick={() => {
                toast(`Ticket sent again to ${g.email}`);
                onClose();
              }}
            >
              Send ticket again
            </Btn>
            <Btn kind="soft" onClick={() => start("edit")}>
              {g.name ? "Change details" : "Add a name"}
            </Btn>
            <Btn kind="soft" onClick={() => start("transfer")}>
              Move to someone else
            </Btn>
            <Btn kind="ghost" onClick={() => setDoing("refund")}>
              {g.free ? "Cancel ticket" : "Refund"}
            </Btn>
          </>
        )
      }
    >
      <div className="ev-gap">
        <div
          className="ev-pass"
          data-off={g.state === "refunded" ? "" : undefined}
        >
          <QR seed={g.code} label={`Ticket code ${g.code}`} />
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
              label: g.free ? "Put on the guest list" : "Bought",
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
      </div>
    </Sheet>
  );
}
