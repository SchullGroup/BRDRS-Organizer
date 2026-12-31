import { useState } from "react";
import { X } from "lucide-react";
import { Btn, Confirm, Field, Lines, PickOne, Pills, Sheet } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { showMistake } from "@/lib/showMistake";
import { day, many, money, num, shortDay, toCents, TODAY } from "../lib";
import { may } from "../live/may";
import { tap, useSaving } from "../live/saving";
import { MoneyField } from "../parts/MoneyField";
import { useEv } from "../parts/useEv";
import { isOver, tierState } from "../stats";
import type { Ev } from "../types";
import {
  addPayment,
  addSeller,
  dropPayment,
  inviteAgain,
  setSeller,
} from "./actions";
import { CopyLink } from "./CopyLink";
import {
  cutOf,
  linkTo,
  marketing,
  owedTo,
  paidTo,
  payWords,
  share,
  shownLink,
  sources,
} from "./sums";
import type { Pay, Payment, Seller } from "./types";

/* ---------- What they earn ---------- */
const usePay = (e: Ev, from: Pay) => {
  const [per, setPer] = useState(from.per);
  const [amount, setAmount] = useState<number | null>(from.amount || null);
  const cheapest = Math.min(
    ...e.tiers.filter((t) => t.price).map((t) => t.price),
  );
  const bad =
    per === "none"
      ? undefined
      : !amount
        ? "How much do they earn?"
        : per === "share" && amount > 100
          ? "100% is the most you can give"
          : per === "ticket" && amount > cheapest
            ? `More than your cheapest ticket, ${money(cheapest, e.currency)}`
            : undefined;
  const pay: Pay = { per, amount: per === "none" ? 0 : (amount ?? 0) };
  return { per, setPer, amount, setAmount, bad, pay };
};
function PayFields({
  p,
  tried,
}: {
  p: ReturnType<typeof usePay>;
  tried: boolean;
}) {
  const e = useEv();
  const error = tried ? p.bad : undefined;
  // One real ticket makes a percentage mean something.
  const paid = e.tiers.filter((x) => x.price);
  const t = paid.find((x) => tierState(e, x) === "onsale") ?? paid[0];
  return (
    <>
      <PickOne
        label="What they earn"
        value={p.per}
        onPick={(per) => {
          p.setPer(per);
          p.setAmount(null);
        }}
        items={[
          { id: "ticket", title: "An amount for each ticket" },
          { id: "share", title: "A share of the ticket price" },
          { id: "none", title: "Nothing, just count their sales" },
        ]}
      />
      {p.per === "ticket" && (
        <MoneyField
          key="ticket"
          label="For each ticket"
          currency={e.currency}
          value={p.amount}
          onValue={p.setAmount}
          error={error}
        />
      )}
      {p.per === "share" && (
        <Field
          key="share"
          label="Percent of the price"
          inputMode="decimal"
          value={p.amount ?? ""}
          onChange={(x) => {
            const n = x.target.value.replace(/[^\d.]/g, "");
            p.setAmount(n ? Number(n) : null);
          }}
          error={error}
          hint={
            t && p.amount && !p.bad
              ? `${money(cutOf(p.pay, { qty: 1, total: t.price }), e.currency)} from a ${money(t.price, e.currency)} ticket`
              : undefined
          }
          autoComplete="off"
        />
      )}
    </>
  );
}

export function NewSeller({
  onClose,
  onMade,
}: {
  onClose: () => void;
  onMade: (made: { id: string; invite: string }) => void;
}) {
  const e = useEv();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Seller["kind"]>("promoter");
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useSaving();
  const p = usePay(e, { per: "ticket", amount: 0 });
  const badName = !name.trim() ? "Who are you inviting?" : undefined;
  const make = () => {
    setTried(true);
    showMistake();
    if (badName || p.bad) return;
    void run(async () =>
      onMade(await addSeller(e, { name: name.trim(), kind, pay: p.pay })),
    );
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Invite someone to sell"
      actions={
        <Btn busy={busy} onClick={make}>
          Make their invite
        </Btn>
      }
    >
      <div className="k-form gap-5!">
        <Field
          label="Name"
          value={name}
          maxLength={60}
          onChange={(x) => setName(x.target.value)}
          error={tried ? badName : undefined}
          autoComplete="off"
        />
        <div className="grid gap-3">
          <span className="k-legend">They’re a</span>
          <Pills
            label="They’re a"
            value={kind}
            onPick={setKind}
            items={[
              { id: "promoter", name: "Promoter" },
              { id: "host", name: "Host" },
            ]}
          />
        </div>
        <div className="grid gap-3">
          <span className="k-legend">What they earn</span>
          <PayFields p={p} tried={tried} />
        </div>
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

/* ---------- One person ---------- */
/** Their page's address is only shown when it's made. Making another turns the old one off. */
function NewAddress({
  s,
  invite,
  busy,
  onMake,
}: {
  s: Seller;
  invite?: string;
  busy: boolean;
  onMake: () => void;
}) {
  const first = s.name.split(" ")[0];
  const [what, make] =
    s.state === "declined"
      ? [
          `${first} said no. If they change their mind, invite them again.`,
          "Invite again",
        ]
      : s.state === "invited"
        ? [
            `If ${first} has lost their invite, make a new one. The one you sent before stops working.`,
            "Make a new invite",
          ]
        : [
            `${first}’s own page shows how they’re doing and what they’re owed. If they’ve lost its address, make a new one. The old one stops working.`,
            "Make a new address",
          ];
  return (
    <div className="grid gap-3">
      {invite ? (
        <>
          <p className="k-soft leading-relaxed">
            Send this to {first} only: it opens their own page. Copy it now,
            because we only show it once.
          </p>
          <CopyLink
            shown={invite.replace(/^https?:\/\//, "")}
            link={invite}
            label="Copy address"
          />
        </>
      ) : (
        <>
          <p className="k-soft leading-relaxed">{what}</p>
          <Btn
            small
            kind="soft"
            className="justify-self-start"
            busy={busy}
            onClick={onMake}
          >
            {make}
          </Btn>
        </>
      )}
    </div>
  );
}
type Doing = "look" | "pay" | "terms";

interface Props {
  /** The address to send them. Missing when it was made on another visit: the backend only says it once. */
  invite?: string;
  onInvite: (link: string) => void;
  onClose: () => void;
}
export function SellerSheet({ id, ...props }: Props & { id: string }) {
  const s = marketing(useEv()).sellers.find((x) => x.id === id);
  return s ? <OneSeller s={s} {...props} /> : null;
}
function OneSeller({ s, invite, onInvite, onClose }: Props & { s: Seller }) {
  const e = useEv();
  const came = sources(e).of(s.id);
  const owed = owedTo(s, came);
  const paid = paidTo(s);
  const ahead = toCents(paid - came.earned);
  const [doing, setDoing] = useState<Doing>("look");
  const [asking, setAsking] = useState(false);
  const [tried, setTried] = useState(false);
  const [amount, setAmount] = useState<number | null>(owed);
  const [on, setOn] = useState(TODAY);
  const p = usePay(e, s.pay);
  const over = isOver(e);
  const first = s.name.split(" ")[0];
  const [key, setKey] = useState("");
  const { busy, error, run } = useSaving();
  const start = (next: Doing) => {
    setTried(false);
    setAmount(owed);
    setKey(crypto.randomUUID());
    setDoing(next);
  };
  const note = async () => {
    setTried(true);
    showMistake();
    if (badPaid || !amount) return;
    let id = "";
    const ok = await run(async () => {
      id = await addPayment(e, s.id, { amount, on }, key);
    });
    if (!ok) return;
    toast(`${money(amount, e.currency)} marked as paid`, {
      label: "Undo",
      run: () => void tap(() => dropPayment(e, s.id, id)),
    });
    setDoing("look");
  };
  const unnote = async ({ id, ...paid }: Payment) => {
    if (await run(() => dropPayment(e, s.id, id)))
      toast("Payment removed", {
        label: "Undo",
        run: () =>
          void tap(() => addPayment(e, s.id, paid, crypto.randomUUID())),
      });
  };
  const remake = () =>
    run(async () => onInvite(await inviteAgain(e, s.id)), "New address made");
  const badPaid = !amount
    ? "How much did you pay?"
    : amount > owed
      ? `That’s more than you owe, ${money(owed, e.currency)}`
      : undefined;
  const back = (
    <Btn kind="soft" onClick={() => setDoing("look")}>
      Back
    </Btn>
  );

  if (doing === "pay")
    return (
      <Sheet
        open
        onClose={onClose}
        side
        title={`Mark ${first} as paid`}
        actions={
          <>
            <Btn busy={busy} onClick={note}>
              Mark as paid
            </Btn>
            {back}
          </>
        }
      >
        <div className="k-form gap-5!">
          <p className="k-soft leading-relaxed">
            Once you’ve paid {first} yourself, note it here. BRDRS doesn’t move
            this money. {first} sees the note on their page.
          </p>
          <MoneyField
            label="How much you paid"
            currency={e.currency}
            value={amount}
            onValue={setAmount}
            error={tried ? badPaid : undefined}
          />
          <Field
            label="When"
            type="date"
            max={TODAY}
            value={on}
            onChange={(x) => x.target.value && setOn(x.target.value)}
          />
          <FormAlert message={error} />
        </div>
      </Sheet>
    );
  if (doing === "terms")
    return (
      <Sheet
        open
        onClose={onClose}
        side
        title={`What ${first} earns`}
        actions={
          <>
            <Btn
              busy={busy}
              onClick={async () => {
                setTried(true);
                showMistake();
                if (p.bad) return;
                const ok = await run(
                  () => setSeller(e, s.id, { pay: p.pay }),
                  "Saved. It counts from their next sale",
                );
                if (ok) setDoing("look");
              }}
            >
              Save
            </Btn>
            {back}
          </>
        }
      >
        <div className="k-form gap-5!">
          <p className="k-soft leading-relaxed">
            This counts from their next sale. What they’ve earned already stays
            the same. Tell {first} before you change it.
          </p>
          <div className="grid gap-3">
            <PayFields p={p} tried={tried} />
          </div>
          <FormAlert message={error} />
        </div>
      </Sheet>
    );

  const invited = s.state === "invited";
  const gone = s.state === "removed" || s.state === "declined";
  const runs = may(e, "run");
  const pays = may(e, "refunds");
  // Once the event is over there's nothing to say yes to, but a seller may still want to see what they're owed.
  const again =
    LIVE &&
    runs &&
    (invited ? !over && !invite : s.state !== "removed" && !(over && gone));
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={s.name}
      actions={
        <>
          {owed > 0 && pays && (
            <Btn onClick={() => start("pay")}>Mark as paid</Btn>
          )}
          {!over && !gone && runs && (
            <>
              <Btn kind="soft" onClick={() => start("terms")}>
                Change what they earn
              </Btn>
              {!invited && (
                <Btn
                  kind="soft"
                  busy={busy}
                  onClick={() =>
                    run(
                      () =>
                        setSeller(e, s.id, {
                          state: s.state === "paused" ? "selling" : "paused",
                        }),
                      s.state === "paused"
                        ? `${first} is selling again`
                        : `${first} is paused`,
                    )
                  }
                >
                  {s.state === "paused" ? "Start again" : "Pause"}
                </Btn>
              )}
              <Btn kind="ghost" onClick={() => setAsking(true)}>
                {invited ? "Cancel invite" : "Remove"}
              </Btn>
            </>
          )}
        </>
      }
    >
      <div className="ev-gap">
        {invited ? (
          invite && (
            <>
              <p className="k-soft leading-relaxed">
                Send {first} this invite. When they say yes they get their own
                link, and you see them selling here.
                {LIVE && " Copy it now, because we only show it once."}
              </p>
              <CopyLink
                shown={invite.replace(/^https?:\/\//, "")}
                link={invite}
                label="Copy invite"
              />
              {/* A real one would let the organiser answer for them. */}
              {!LIVE && (
                <Btn
                  kind="ghost"
                  small
                  className="justify-self-start"
                  to={invite.slice(location.origin.length)}
                >
                  See what {first} sees
                </Btn>
              )}
            </>
          )
        ) : (
          <>
            {s.state === "selling" && !over && (
              <CopyLink shown={shownLink(e, s.code)} link={linkTo(e, s.code)} />
            )}
            {(s.state === "paused" || gone) && (
              <p className="k-soft leading-relaxed">
                {s.state === "paused"
                  ? `${first} is paused. Their link still opens your event page, but new sales don’t count for them.`
                  : `${first} isn’t selling for you any more. Their link still opens your event page.`}
              </p>
            )}
          </>
        )}
        {again && (
          <NewAddress s={s} invite={invite} busy={busy} onMake={remake} />
        )}
        <Lines
          rows={[
            { label: "Earns", value: payWords(s.pay, e.currency) },
            ...(invited
              ? []
              : [
                  { label: "Visits", value: num(s.visits) },
                  {
                    label: "Bought",
                    value: `${many(came.buyers, "person", "people")}, ${share(came.buyers, s.visits)}`,
                  },
                  { label: "Tickets", value: num(came.tickets) },
                  { label: "Money in", value: money(came.money, e.currency) },
                ]),
            ...(came.earned || paid
              ? [
                  {
                    label: "Earned so far",
                    value: money(came.earned, e.currency),
                  },
                  { label: "Paid", value: money(paid, e.currency) },
                ]
              : []),
          ]}
          total={
            came.earned || paid
              ? ahead > 0
                ? {
                    label: "Paid ahead, after refunds",
                    value: money(ahead, e.currency),
                  }
                : { label: "You owe", value: money(owed, e.currency) }
              : undefined
          }
        />
        {s.paid.length > 0 && (
          <div className="grid gap-2">
            <h3 className="k-legend">What you’ve paid</h3>
            <ul className="ev-names">
              {[...s.paid]
                .sort((a, b) => b.on.localeCompare(a.on))
                .map((x) => (
                  <li key={x.id}>
                    <span>
                      <b>{money(x.amount, e.currency)}</b>
                      <small>{day(x.on, true)}</small>
                    </span>
                    {pays && (
                      <button
                        type="button"
                        className="k-x"
                        aria-label={`Remove the payment on ${shortDay(x.on)}`}
                        disabled={busy}
                        onClick={() => unnote(x)}
                      >
                        <X aria-hidden />
                      </button>
                    )}
                  </li>
                ))}
            </ul>
          </div>
        )}
        {!asking && <FormAlert message={error} />}
      </div>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={invited ? `Cancel ${first}’s invite?` : `Remove ${s.name}?`}
        action={invited ? "Cancel invite" : "Remove"}
        danger
        busy={busy}
        onConfirm={async () => {
          const ok = await run(
            () => setSeller(e, s.id, { state: "removed" }),
            invited ? "Invite cancelled" : `${s.name} removed`,
          );
          if (ok) onClose();
        }}
      >
        {invited
          ? "The link you sent stops working."
          : `New sales stop counting for them. Their link still opens your event page.${owed ? ` You still owe them ${money(owed, e.currency)}.` : ""}`}
        <FormAlert message={error} />
      </Confirm>
    </Sheet>
  );
}
