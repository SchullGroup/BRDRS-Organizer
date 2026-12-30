import { useState } from "react";
import { X } from "lucide-react";
import { Btn, Confirm, Field, Lines, PickOne, Pills, Sheet } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { day, many, money, newId, num, shortDay, toCents, TODAY } from "../lib";
import { lend } from "../parts/lend";
import { MoneyField } from "../parts/MoneyField";
import { useEv } from "../parts/useEv";
import { isOver, tierState } from "../stats";
import { edit } from "../store";
import type { Ev } from "../types";
import { CopyLink } from "./CopyLink";
import {
  cutOf,
  linkTo,
  marketing,
  newCode,
  owedTo,
  paidTo,
  payWords,
  share,
  shownLink,
  sources,
} from "./sums";
import type { Pay, Seller } from "./types";

const putSellers = (e: Ev, change: (all: Seller[]) => Seller[]) => {
  edit(e.id, (x) => ({
    marketing: { ...marketing(x), sellers: change(marketing(x).sellers) },
  }));
  lend(e.id);
};
const invitePath = (e: Ev, id: string) => eventPath(e.id, `sell?for=${id}`);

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
  onMade: (id: string) => void;
}) {
  const e = useEv();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Seller["kind"]>("promoter");
  const [tried, setTried] = useState(false);
  const p = usePay(e, { per: "ticket", amount: 0 });
  const badName = !name.trim() ? "Who are you inviting?" : undefined;
  const make = () => {
    setTried(true);
    showMistake();
    if (badName || p.bad) return;
    const id = newId();
    putSellers(e, (all) => [
      ...all,
      {
        id,
        name: name.trim(),
        kind,
        pay: p.pay,
        code: newCode(e, name.trim().split(/\s+/)[0]),
        visits: 0,
        state: "invited",
        paid: [],
      },
    ]);
    onMade(id);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Invite someone to sell"
      actions={<Btn onClick={make}>Make their invite</Btn>}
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
      </div>
    </Sheet>
  );
}

/* ---------- One person ---------- */
type Doing = "look" | "pay" | "terms";

export function SellerSheet({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const s = marketing(useEv()).sellers.find((x) => x.id === id);
  return s ? <OneSeller s={s} onClose={onClose} /> : null;
}
function OneSeller({ s, onClose }: { s: Seller; onClose: () => void }) {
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
  const put = (change: Partial<Seller>) =>
    putSellers(e, (all) =>
      all.map((x) => (x.id === s.id ? { ...x, ...change } : x)),
    );
  const start = (next: Doing) => {
    setTried(false);
    setAmount(owed);
    setDoing(next);
  };
  const back = (
    <Btn kind="soft" onClick={() => setDoing("look")}>
      Back
    </Btn>
  );

  if (doing === "pay") {
    const bad = !amount
      ? "How much did you pay?"
      : amount > owed
        ? `That’s more than you owe, ${money(owed, e.currency)}`
        : undefined;
    return (
      <Sheet
        open
        onClose={onClose}
        side
        title={`Mark ${first} as paid`}
        actions={
          <>
            <Btn
              onClick={() => {
                setTried(true);
                showMistake();
                if (bad || !amount) return;
                const row = { id: newId(), amount, on };
                put({ paid: [...s.paid, row] });
                toast(`${money(amount, e.currency)} marked as paid`, {
                  label: "Undo",
                  run: () => put({ paid: s.paid }),
                });
                setDoing("look");
              }}
            >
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
            error={tried ? bad : undefined}
          />
          <Field
            label="When"
            type="date"
            max={TODAY}
            value={on}
            onChange={(x) => x.target.value && setOn(x.target.value)}
          />
        </div>
      </Sheet>
    );
  }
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
              onClick={() => {
                setTried(true);
                showMistake();
                if (p.bad) return;
                put({ pay: p.pay });
                toast("Saved. It counts from their next sale");
                setDoing("look");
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
        </div>
      </Sheet>
    );

  const invited = s.state === "invited";
  const gone = s.state === "removed" || s.state === "declined";
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={s.name}
      actions={
        <>
          {owed > 0 && <Btn onClick={() => start("pay")}>Mark as paid</Btn>}
          {!over && !gone && (
            <>
              <Btn kind="soft" onClick={() => start("terms")}>
                Change what they earn
              </Btn>
              {!invited && (
                <Btn
                  kind="soft"
                  onClick={() => {
                    put({ state: s.state === "paused" ? "selling" : "paused" });
                    toast(
                      s.state === "paused"
                        ? `${first} is selling again`
                        : `${first} is paused`,
                    );
                  }}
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
          <>
            <p className="k-soft leading-relaxed">
              Send {first} this invite. When they say yes they get their own
              link, and you see them selling here.
            </p>
            <CopyLink
              shown={`${location.host}${invitePath(e, s.id)}`}
              link={`${location.origin}${invitePath(e, s.id)}`}
              label="Copy invite"
            />
            <Btn
              kind="ghost"
              small
              className="justify-self-start"
              to={invitePath(e, s.id)}
            >
              See what {first} sees
            </Btn>
          </>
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
                    <button
                      type="button"
                      className="k-x"
                      aria-label={`Remove the payment on ${shortDay(x.on)}`}
                      onClick={() => {
                        put({ paid: s.paid.filter((y) => y.id !== x.id) });
                        toast("Payment removed", {
                          label: "Undo",
                          run: () => put({ paid: s.paid }),
                        });
                      }}
                    >
                      <X aria-hidden />
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={invited ? `Cancel ${first}’s invite?` : `Remove ${s.name}?`}
        action={invited ? "Cancel invite" : "Remove"}
        danger
        onConfirm={() => {
          put({ state: "removed" });
          toast(invited ? "Invite cancelled" : `${s.name} removed`);
          onClose();
        }}
      >
        {invited
          ? "The link you sent stops working."
          : `New sales stop counting for them. Their link still opens your event page.${owed ? ` You still owe them ${money(owed, e.currency)}.` : ""}`}
      </Confirm>
    </Sheet>
  );
}
