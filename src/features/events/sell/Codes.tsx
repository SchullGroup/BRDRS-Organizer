import { useState } from "react";
import { Btn, Empty, Field, Pills, Sheet, Status, Table } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { showMistake } from "@/lib/showMistake";
import { daysTo, many, money, num, shortDay, sign, TODAY } from "../lib";
import { tap, useSaving } from "../live/saving";
import { Head } from "../parts/bits";
import { useEv } from "../parts/useEv";
import type { Promo, Tier } from "../types";
import { addPromo, editPromo } from "./actions";
import { badCode, tidyCode, tierNames } from "./codeRules";

/** Which tickets something is for. None picked means all of them, unless `every` is null: then they have to choose. */
export function PickTiers({
  tiers,
  value,
  onPick,
  label = "Works on",
  every = "Every ticket",
  error,
}: {
  tiers: Tier[];
  value: string[];
  onPick: (ids: string[]) => void;
  label?: string;
  every?: string | null;
  error?: string;
}) {
  return (
    <div className="grid gap-3">
      <span className="k-legend">{label}</span>
      <Pills
        label={label}
        value={every && !value.length ? ["all"] : value}
        onPick={(id) =>
          onPick(
            id === "all"
              ? []
              : value.includes(id)
                ? value.filter((x) => x !== id)
                : [...value, id],
          )
        }
        items={[
          ...(every ? [{ id: "all", name: every }] : []),
          ...tiers.map((t) => ({ id: t.id, name: t.name })),
        ]}
      />
      {error && (
        <span className="k-field">
          <span className="err">{error}</span>
        </span>
      )}
    </div>
  );
}
function PromoSheet({
  promo,
  onClose,
}: {
  promo: Promo | null;
  onClose: () => void;
}) {
  const e = useEv();
  const [code, setCode] = useState(promo?.code ?? "");
  const [kind, setKind] = useState<Promo["kind"]>(promo?.kind ?? "percent");
  const [off, setOff] = useState(String(promo?.off ?? 10));
  const [tiers, setTiers] = useState<string[]>(promo?.tiers ?? []);
  const [limit, setLimit] = useState(String(promo?.limit ?? ""));
  const [each, setEach] = useState(String(promo?.perPerson ?? 1));
  const [ends, setEnds] = useState(promo?.ends ?? "");
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useSaving();
  const clean = tidyCode(code);
  const n = Number(off);
  const cheapest = Math.min(
    ...e.tiers
      .filter((t) => t.price && (!tiers.length || tiers.includes(t.id)))
      .map((t) => t.price),
  );
  const bad = promo
    ? {}
    : {
        code: !clean
          ? "Type a code, for example POUI10"
          : e.promos.some((p) => p.code === clean)
            ? "You already have this code"
            : badCode(clean),
        off: !n
          ? "How much off?"
          : kind === "percent" && n > 100
            ? "100% is the most you can take off"
            : kind === "amount" && n > cheapest
              ? `More than the cheapest ticket, ${money(cheapest, e.currency)}`
              : undefined,
      };
  const badEnds =
    ends && ends < TODAY && ends !== promo?.ends
      ? "This day has gone"
      : undefined;
  const badLimit =
    promo && limit && Number(limit) < promo.used
      ? `${many(promo.used, "person has", "people have")} used it already`
      : undefined;
  const save = async () => {
    setTried(true);
    showMistake();
    if (bad.code || bad.off || badEnds || badLimit) return;
    const rules = {
      tiers,
      limit: Number(limit) || null,
      ends: ends || null,
      ...(LIVE && { perPerson: Number(each) || 1 }),
    };
    if (
      await run(
        () =>
          promo
            ? editPromo(e, promo, rules)
            : addPromo(e, { code: clean, kind, off: n, ...rules }),
        promo ? `${promo.code} saved` : `${clean} is live`,
      )
    )
      onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={promo?.code ?? "New promo code"}
      actions={
        <Btn busy={busy} onClick={save}>
          {promo ? "Save" : "Create code"}
        </Btn>
      }
    >
      <div className="k-form ev-form gap-5!">
        {promo ? (
          <p className="k-soft leading-relaxed">
            Takes{" "}
            {kind === "percent"
              ? `${promo.off}%`
              : money(promo.off, e.currency)}{" "}
            off. People may already have the code, so to change how much it
            takes off, switch this one off and make another.
          </p>
        ) : (
          <>
            <Field
              label="Code"
              value={code}
              onChange={(x) => setCode(x.target.value.toUpperCase())}
              error={tried ? bad.code : undefined}
              hint="Short and easy to say out loud"
              autoComplete="off"
            />
            <Pills
              label="Kind of discount"
              value={kind}
              onPick={setKind}
              items={[
                { id: "percent", name: "Percentage" },
                { id: "amount", name: `Amount in ${sign(e.currency)}` },
              ]}
            />
            <Field
              label={
                kind === "percent"
                  ? "Percent off"
                  : `${sign(e.currency)} off each ticket`
              }
              inputMode="decimal"
              value={off}
              onChange={(x) => setOff(x.target.value.replace(/[^\d.]/g, ""))}
              error={tried ? bad.off : undefined}
            />
          </>
        )}
        {e.tiers.length > 1 && (
          <PickTiers tiers={e.tiers} value={tiers} onPick={setTiers} />
        )}
        <div className="k-two items-start">
          <Field
            label="How many uses"
            inputMode="numeric"
            value={limit}
            onChange={(x) => setLimit(x.target.value.replace(/\D/g, ""))}
            error={tried ? badLimit : undefined}
            hint="Leave empty for no limit"
          />
          <Field
            label="Last day"
            type="date"
            min={TODAY}
            value={ends}
            error={tried ? badEnds : undefined}
            onChange={(x) => setEnds(x.target.value)}
            hint="Leave empty to stop it yourself"
          />
        </div>
        {LIVE && (
          <Field
            label="How many times each person can use it"
            inputMode="numeric"
            value={each}
            onChange={(x) => setEach(x.target.value.replace(/\D/g, ""))}
          />
        )}
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

export function Codes({
  adding,
  close,
  add,
}: {
  adding: boolean;
  close: () => void;
  add: () => void;
}) {
  const e = useEv();
  const [open, setOpen] = useState<Promo | null>(null);
  return (
    <>
      <Head
        title="Promo codes"
        note="People type these at checkout. Share one in a post, or give a promoter their own to see what they bring in."
        action={
          <Btn small onClick={add}>
            New code
          </Btn>
        }
      />
      <div className="k-card flush">
        <Table
          label="Promo codes"
          rows={e.promos}
          keyOf={(p) => p.code}
          empty={
            <Empty
              title="No codes yet"
              actions={<Btn onClick={add}>New code</Btn>}
            >
              Start with one for people who came last time.
            </Empty>
          }
          columns={[
            {
              head: "Code",
              cell: (p) => <b className="tracking-wide">{p.code}</b>,
            },
            {
              head: "Takes off",
              cell: (p) =>
                p.kind === "percent" ? `${p.off}%` : money(p.off, e.currency),
            },
            {
              head: "Works on",
              cell: (p) => tierNames(e, p.tiers),
            },
            {
              head: "Used",
              cell: (p) =>
                `${num(p.used)}${p.limit ? ` of ${num(p.limit)}` : ""}`,
              end: true,
            },
            {
              head: "Ends",
              cell: (p) => (p.ends ? shortDay(p.ends) : "When you stop it"),
            },
            {
              head: "",
              cell: (p) => (
                <span className="inline-flex flex-wrap justify-end gap-2">
                  {LIVE && (
                    <Btn
                      small
                      kind="soft"
                      aria-label={`Edit ${p.code}`}
                      onClick={() => setOpen(p)}
                    >
                      Edit
                    </Btn>
                  )}
                  {p.ends && daysTo(p.ends) < 0 ? (
                    <Status>Ended</Status>
                  ) : (
                    <Btn
                      small
                      kind="soft"
                      onClick={() =>
                        void tap(
                          () => editPromo(e, p, { on: !p.on }),
                          p.on
                            ? `${p.code} switched off`
                            : `${p.code} switched on`,
                        )
                      }
                    >
                      {p.on ? "Switch off" : "Switch on"}
                    </Btn>
                  )}
                </span>
              ),
              end: true,
            },
          ]}
        />
      </div>
      {(adding || open) && (
        <PromoSheet
          key={open?.code ?? "new"}
          promo={open}
          onClose={() => (open ? setOpen(null) : close())}
        />
      )}
    </>
  );
}
