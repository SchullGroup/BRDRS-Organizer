import { useState } from "react";
import type { Currency } from "@/types/trip";
import { Btn, Field, Outcome, Pills, Select, Sheet } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { showMistake } from "@/lib/showMistake";
import { useSaving } from "../live/saving";
import { useGet } from "../live/useGet";
import { useEv } from "../parts/useEv";
import { sendPayCode, setPayTo, type PayDetails } from "./actions";

/** Where money can go to a phone, and what each country dials. */
const WALLETS: Partial<Record<Currency, { dial: string; names: string[] }>> = {
  NGN: { dial: "234", names: ["Moniepoint", "MTN MoMo", "OPay", "PalmPay"] },
  GHS: { dial: "233", names: ["MTN MoMo", "Telecel Cash", "AT Money"] },
  KES: { dial: "254", names: ["M-Pesa", "Airtel Money"] },
  RWF: { dial: "250", names: ["MTN MoMo", "Airtel Money"] },
};
/** 0803… and 803… become +234803…. */
const phoneOf = (text: string, dial: string) => {
  const digits = text.replace(/\D/g, "");
  return text.trim().startsWith("+") || digits.startsWith(dial)
    ? `+${digits}`
    : `+${dial}${digits.replace(/^0+/, "")}`;
};

/** Only the company's owner sees this. A Nigerian bank tells us whose account it is, so they aren't asked. */
export function PayTo({ onClose }: { onClose: () => void }) {
  const e = useEv();
  const wallets = WALLETS[e.currency];
  const [way, setWay] = useState<"bank" | "mobile">("bank");
  const [holder, setHolder] = useState("");
  const [bank, setBank] = useState("");
  const [number, setNumber] = useState("");
  const [repeat, setRepeat] = useState("");
  const [tried, setTried] = useState(false);
  const [name, setName] = useState<string | null>(null);
  /** What they typed, while we wait for the numbers we emailed them. */
  const [ready, setReady] = useState<PayDetails | null>(null);
  const [code, setCode] = useState("");
  const [resent, setResent] = useState(false);
  const { busy, error, clear, run } = useSaving();
  const listed = e.currency === "NGN" && way === "bank";
  const {
    got: banks,
    error: noBanks,
    again,
  } = useGet<{ name: string; code: string }[]>(
    listed ? "/organiser/banks" : null,
  );
  const phone =
    wallets && way === "mobile" ? phoneOf(number, wallets.dial) : "";
  const bad = {
    holder:
      !listed && holder.trim().length < 2
        ? "Enter the name on the account"
        : undefined,
    bank:
      bank.trim().length < 2
        ? way === "bank"
          ? "Choose the bank"
          : "Choose who it’s with"
        : undefined,
    number:
      way === "mobile"
        ? phone.length < 11 || phone.length > 16
          ? "Check the phone number"
          : undefined
        : listed && number.length !== 10
          ? "Nigerian account numbers have 10 digits"
          : number.length < 6
            ? "Check the account number"
            : undefined,
    repeat: repeat !== number ? "These don’t match" : undefined,
  };
  const err = (k: keyof typeof bad) => (tried ? bad[k] : undefined);
  const typed = (s: string) =>
    way === "bank" ? s.replace(/\D/g, "").slice(0, 20) : s.slice(0, 24);
  const next = async () => {
    setTried(true);
    showMistake();
    if (Object.values(bad).some(Boolean)) return;
    const found = banks?.find((b) => b.code === bank);
    const details: PayDetails =
      way === "mobile"
        ? {
            method: "MOBILE_MONEY",
            mobileProvider: bank,
            walletPhone: phone,
            accountHolder: holder.trim(),
          }
        : {
            method: "BANK",
            bankName: found?.name ?? bank.trim(),
            bankCode: found?.code,
            // The bank's own name for the account replaces this.
            accountHolder: listed ? e.host || e.name : holder.trim(),
            accountNumber: number,
          };
    if (!(await run(() => sendPayCode(e)))) return;
    setReady(details);
    setCode("");
    setResent(false);
    setTried(false);
  };
  const save = async () => {
    setTried(true);
    showMistake();
    if (!ready || code.length !== 6) return;
    await run(async () => setName(await setPayTo(e, ready, code)));
  };
  if (name !== null)
    return (
      <Sheet
        open
        onClose={onClose}
        title="Where we pay you"
        actions={
          <>
            <Btn onClick={onClose}>Done</Btn>
            {listed && (
              <Btn
                kind="soft"
                onClick={() => {
                  setName(null);
                  setReady(null);
                  setTried(false);
                }}
              >
                That’s not right
              </Btn>
            )}
          </>
        }
      >
        <Outcome mood="happy" title="Account saved">
          {listed
            ? `The bank says it belongs to ${name}. If that isn’t you or your company, change it now.`
            : "We check it before the first payout."}{" "}
          We’ve emailed you about the change, in case it wasn’t you.
        </Outcome>
      </Sheet>
    );
  if (ready)
    return (
      <Sheet
        open
        onClose={onClose}
        title="Check it’s you"
        actions={
          <>
            <Btn busy={busy} onClick={save}>
              Save account
            </Btn>
            <Btn
              kind="soft"
              onClick={() => {
                setReady(null);
                setTried(false);
                clear();
              }}
            >
              Change the details
            </Btn>
          </>
        }
      >
        <div className="k-form gap-5!">
          <p className="k-soft leading-relaxed">
            We’ve emailed six numbers to the address you sign in with. Enter
            them to save this account.
          </p>
          <Field
            label="Six numbers"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(x) => setCode(x.target.value.replace(/\D/g, ""))}
            error={
              tried && code.length !== 6
                ? "Enter all six numbers from the email"
                : undefined
            }
            autoFocus
          />
          {resent && !error && (
            <p role="status" className="k-soft">
              We’ve sent new numbers. The old ones no longer work.
            </p>
          )}
          <FormAlert message={error} />
          <Btn
            small
            kind="soft"
            className="justify-self-start"
            disabled={busy}
            onClick={async () => setResent(await run(() => sendPayCode(e)))}
          >
            Send new numbers
          </Btn>
        </div>
      </Sheet>
    );
  return (
    <Sheet
      open
      onClose={onClose}
      title="Where we pay you"
      actions={
        <Btn busy={busy} disabled={listed && !banks} onClick={next}>
          Continue
        </Btn>
      }
    >
      <div className="k-form gap-5!">
        <p className="k-soft leading-relaxed">
          It has to be in your name or your company’s, and take {e.currency}.
          Every event you run in {e.currency} is paid here.
        </p>
        {wallets && (
          <Pills
            label="How to pay you"
            value={way}
            onPick={(to) => {
              setWay(to);
              setBank("");
              setNumber("");
              setRepeat("");
              setTried(false);
            }}
            items={[
              { id: "bank", name: "Bank account" },
              { id: "mobile", name: "Mobile money" },
            ]}
          />
        )}
        {listed || way === "mobile" ? (
          <Select
            label={way === "bank" ? "Bank" : "Who it’s with"}
            value={bank}
            onChange={(x) => setBank(x.target.value)}
            error={err("bank")}
            disabled={listed && !banks}
          >
            <option value="">
              {listed && !banks && !noBanks
                ? "Getting the banks…"
                : "Choose one"}
            </option>
            {listed
              ? banks?.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))
              : wallets?.names.map((n) => <option key={n}>{n}</option>)}
          </Select>
        ) : (
          <Field
            label="Bank"
            value={bank}
            maxLength={100}
            onChange={(x) => setBank(x.target.value)}
            error={err("bank")}
            autoComplete="off"
          />
        )}
        {listed && noBanks && (
          <div className="grid gap-3">
            <FormAlert message={noBanks} />
            <Btn
              small
              kind="soft"
              className="justify-self-start"
              onClick={again}
            >
              Try again
            </Btn>
          </div>
        )}
        <Field
          label={way === "bank" ? "Account number" : "Phone number"}
          inputMode={way === "bank" ? "numeric" : "tel"}
          value={number}
          onChange={(x) => setNumber(typed(x.target.value))}
          error={err("number")}
          autoComplete="off"
        />
        <Field
          label={way === "bank" ? "Account number again" : "Phone number again"}
          inputMode={way === "bank" ? "numeric" : "tel"}
          value={repeat}
          onChange={(x) => setRepeat(typed(x.target.value))}
          error={err("repeat")}
          autoComplete="off"
        />
        {!listed && (
          <Field
            label="Name on the account"
            value={holder}
            maxLength={150}
            onChange={(x) => setHolder(x.target.value)}
            error={err("holder")}
            autoComplete="off"
          />
        )}
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}
