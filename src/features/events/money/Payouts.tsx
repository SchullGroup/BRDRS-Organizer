import { useState } from "react";
import { Landmark } from "lucide-react";
import {
  Btn,
  Card,
  Empty,
  Field,
  Lines,
  Notice,
  Page,
  Sheet,
  Status,
  Table,
  type Tone,
} from "@/kit/kit";
import { KitLink } from "@/kit/link";
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { downloadCsv } from "@/lib/csv";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { day, money, shortDay, useShow, useTitle } from "../lib";
import { may } from "../live/may";
import { Head } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { holding, totals } from "../stats";
import type { PayTo as Account, Payout } from "../types";
import { PayTo } from "./PayTo";

const STATE: Record<Payout["state"], { tone: Tone; name: string }> = {
  held: { tone: "plain", name: "Held" },
  scheduled: { tone: "info", name: "On its way" },
  sent: { tone: "good", name: "Paid" },
  failed: { tone: "bad", name: "Came back" },
};

const accountState = (a: Account) =>
  a.usableFrom
    ? `New details. We can pay into it from ${shortDay(a.usableFrom)}`
    : a.checked
      ? "Checked and ready"
      : "Saved. We check it before the first payout";

/** The demo's form. A real account is chosen in PayTo. */
function AccountSheet({
  onSave,
  onClose,
}: {
  onSave: (last4: string) => void;
  onClose: () => void;
}) {
  const [holder, setHolder] = useState("");
  const [bank, setBank] = useState("");
  const [number, setNumber] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const bad = {
    holder: !holder.trim() ? "Enter the name on the account" : undefined,
    bank: !bank.trim() ? "Enter the bank" : undefined,
    number: number.length < 6 ? "Check the account number" : undefined,
    again: again !== number ? "These don’t match" : undefined,
  };
  const err = (k: keyof typeof bad) => (tried ? bad[k] : undefined);
  const digits = (s: string) => s.replace(/\D/g, "").slice(0, 20);
  return (
    <Sheet
      open
      onClose={onClose}
      title="Where we pay you"
      actions={
        <Btn
          onClick={() => {
            setTried(true);
            showMistake();
            if (!Object.values(bad).some(Boolean)) onSave(number.slice(-4));
          }}
        >
          Save account
        </Btn>
      }
    >
      <div className="k-form gap-5!">
        <p className="k-soft leading-relaxed">
          It has to be in your name or your company’s. We check it before the
          first payout.
        </p>
        <Field
          label="Name on the account"
          value={holder}
          onChange={(x) => setHolder(x.target.value)}
          error={err("holder")}
          autoComplete="off"
        />
        <Field
          label="Bank"
          value={bank}
          onChange={(x) => setBank(x.target.value)}
          error={err("bank")}
          autoComplete="off"
        />
        <Field
          label="Account number"
          inputMode="numeric"
          value={number}
          onChange={(x) => setNumber(digits(x.target.value))}
          error={err("number")}
          autoComplete="off"
        />
        <Field
          label="Account number again"
          inputMode="numeric"
          value={again}
          onChange={(x) => setAgain(digits(x.target.value))}
          error={err("again")}
          autoComplete="off"
        />
      </div>
    </Sheet>
  );
}

export function Payouts() {
  const e = useEv();
  useTitle(`Payouts, ${e.name}`);
  const show = useShow();
  const [sample, setSample] = useState<{
    last4: string;
    checking: boolean;
  } | null>(
    show === "no-account"
      ? null
      : { last4: "0142", checking: show === "checking" },
  );
  const [editing, setEditing] = useState(false);
  const t = totals(e);
  const { costumes, merch, fees, total } = holding(e);
  const payouts: Payout[] =
    show === "failed"
      ? [
          {
            id: "f1",
            amount: total,
            label: "First payout",
            state: "failed",
            on: "2026-12-27",
          },
        ]
      : e.payouts;
  // A real one that came back stays in the list after the money has gone out again, so only the newest counts.
  const failed = LIVE
    ? payouts[0]?.state === "failed" && payouts[0]
    : payouts.find((p) => p.state === "failed");
  const sent = payouts
    .filter((p) => p.state === "sent")
    .reduce((n, p) => n + p.amount, 0);
  const plan = e.payoutPlan;
  const done = !LIVE && e.status === "finished" && !failed;
  const mine = may(e, "team");
  const real = plan?.account;
  const account = LIVE
    ? real && {
        name: `${real.name}, ending ${real.last4}`,
        note: `${real.holder}. ${failed ? "Your bank didn’t accept it" : accountState(real)}`,
      }
    : sample && {
        name: `Account ending ${sample.last4}`,
        note: sample.checking
          ? "Being checked"
          : failed
            ? "Your bank didn’t accept it"
            : "Checked and ready",
      };

  const sheet =
    editing &&
    (LIVE ? (
      <PayTo onClose={() => setEditing(false)} />
    ) : (
      <AccountSheet
        onClose={() => setEditing(false)}
        onSave={(last4) => {
          setSample({ last4, checking: true });
          setEditing(false);
          toast("Account saved. We’re checking it now");
        }}
      />
    ));
  if (e.status === "cancelled")
    return (
      <Page title="Payouts">
        <Notice
          title="Nothing to pay out"
          actions={
            <Btn small kind="soft" to={eventPath(e.id, "orders?tab=refunded")}>
              See refunds
            </Btn>
          }
        >
          This event was cancelled and every order was refunded.
        </Notice>
      </Page>
    );
  const nothing = LIVE ? !t.gross && !merch : !e.orders.length;
  if (show === "empty" || (nothing && !payouts.length))
    return (
      <Page title="Payouts">
        <Empty
          title="Nothing to pay out yet"
          actions={
            mine &&
            (!account ? (
              <Btn onClick={() => setEditing(true)}>Add your bank account</Btn>
            ) : (
              LIVE && (
                <Btn kind="soft" onClick={() => setEditing(true)}>
                  Change where we pay you
                </Btn>
              )
            ))
          }
        >
          Ticket money collects here as you sell.
          {LIVE && account && ` We’ll pay it to ${account.name}.`}
        </Empty>
        {sheet}
      </Page>
    );
  return (
    <Page title="Payouts">
      {failed && (
        <Notice
          tone="bad"
          alert
          title={`Your bank sent back ${money(failed.amount, e.currency)}`}
          actions={
            mine && (
              <Btn small kind="white" onClick={() => setEditing(true)}>
                Check your account details
              </Btn>
            )
          }
        >
          {LIVE
            ? "The money is safe with us. It goes out again once the account details are right."
            : "The money is safe with us. The name or number didn’t match. Fix the details and we’ll send it again."}
        </Notice>
      )}
      {!account && (
        <Notice
          tone="warn"
          title="We don’t know where to pay you"
          actions={
            mine && (
              <Btn small kind="white" onClick={() => setEditing(true)}>
                Add your bank account
              </Btn>
            )
          }
        >
          {mine
            ? "Add it now and it’s one less thing to do after the event."
            : `Only the owner of ${e.host} can add an account. Ask them to do it here.`}
        </Notice>
      )}
      <div className="ev-owed">
        <p>
          <b>{money(plan ? plan.toPay : done ? sent : total, e.currency)}</b>
          <span>
            {plan
              ? `yours from this event, after refunds and BRDRS’s ${plan.fee.percent}%${plan.paid ? `. We’ve paid you ${money(plan.paid, e.currency)} of it so far` : ""}`
              : done
                ? "paid to you for this event"
                : failed
                  ? "waiting for your account details"
                  : "collected so far, after refunds and before fees"}
          </span>
        </p>
      </div>
      <div className="ev-two">
        <div className="ev-gap">
          <Head title="How it adds up" />
          <Lines
            rows={[
              { label: "Tickets", value: money(t.gross, e.currency) },
              ...(costumes
                ? [
                    {
                      label: "Costume deposits and balances",
                      value: money(costumes, e.currency),
                    },
                  ]
                : []),
              ...(merch
                ? [
                    {
                      label: LIVE ? "Merch, after refunds" : "Merch",
                      value: money(merch, e.currency),
                    },
                  ]
                : []),
              ...(fees
                ? [{ label: "Vendor fees", value: money(fees, e.currency) }]
                : []),
              {
                label: LIVE && merch ? "Ticket refunds" : "Refunds",
                value: t.refunded
                  ? money(-t.refunded, e.currency)
                  : money(0, e.currency),
              },
              // TODO(copy): BRDRS to confirm the service fee and who pays it, then show it on paid events too.
              ...(plan
                ? [
                    {
                      label: `BRDRS’s ${plan.fee.percent}%`,
                      value: money(-plan.fee.amount, e.currency),
                    },
                  ]
                : done
                  ? []
                  : [{ label: "BRDRS service fee", value: "To be confirmed" }]),
            ]}
            total={
              plan
                ? { label: "Yours", value: money(plan.toPay, e.currency) }
                : done
                  ? { label: "Paid to you", value: money(sent, e.currency) }
                  : { label: "Before the fee", value: money(total, e.currency) }
            }
          />
        </div>
        <Card title="Where we pay you">
          {account ? (
            <div className="grid gap-5">
              <div className="flex items-center gap-4">
                <span className="ev-ico">
                  <Landmark aria-hidden />
                </span>
                <div className="leading-snug">
                  <b className="font-bold">{account.name}</b>
                  <p className="k-soft">{account.note}</p>
                </div>
              </div>
              {mine ? (
                <Btn
                  kind="soft"
                  className="justify-self-start"
                  onClick={() => setEditing(true)}
                >
                  Change account
                </Btn>
              ) : (
                <p className="k-soft">Only the owner can change it.</p>
              )}
            </div>
          ) : (
            <p className="k-soft">No account yet.</p>
          )}
        </Card>
      </div>
      <Head
        title="Payouts"
        note={
          LIVE && payouts.length > 0
            ? `Everything we’ve sent ${e.host}. One payout can cover several events.`
            : undefined
        }
        action={
          payouts.length > 0 && (
            <Btn
              small
              kind="soft"
              onClick={() => {
                downloadCsv(`${e.id}-payouts.csv`, [
                  ["Payout", "Date", `Amount (${e.currency})`, "Status"],
                  ...payouts.map((p) => [
                    p.ref ? `${p.ref}, ${p.label}` : p.label,
                    p.on ?? "",
                    p.amount,
                    STATE[p.state].name,
                  ]),
                ]);
                toast("Payouts exported");
              }}
            >
              Export
            </Btn>
          )
        }
      />
      {payouts.length ? (
        <div className="k-card flush">
          <Table
            label="Payouts"
            rows={payouts}
            keyOf={(p) => p.id}
            columns={[
              {
                head: "Payout",
                cell: (p) => (
                  <>
                    <b>{p.ref ?? p.label}</b>
                    {p.ref && p.label && <small>{p.label}</small>}
                  </>
                ),
              },
              {
                head: "Date",
                cell: (p) => (p.on ? day(p.on, true) : "Not set"),
              },
              {
                head: "Status",
                cell: (p) => (
                  <Status tone={STATE[p.state].tone}>
                    {STATE[p.state].name}
                  </Status>
                ),
              },
              {
                head: "Amount",
                cell: (p) => money(p.amount, e.currency),
                end: true,
              },
            ]}
          />
        </div>
      ) : (
        // TODO(copy): BRDRS to confirm when organisers are paid.
        <p className="k-soft leading-relaxed">
          {plan?.dueFrom
            ? `We can pay this out from ${day(plan.dueFrom)}, and each payout shows here.`
            : `Your first payout shows here with its date once ${e.end ? `the event ends on ${shortDay(e.end)}` : "the event is over"}.`}{" "}
          Refunds before then come out of the total.{" "}
          <KitLink
            className="k-link"
            to={eventPath(e.id, "orders?tab=refunded")}
          >
            See refunds
          </KitLink>
        </p>
      )}
      {sheet}
    </Page>
  );
}
