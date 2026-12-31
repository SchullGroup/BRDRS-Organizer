import { useState } from "react";
import { Btn, Confirm, Field, Pills, Sheet, Toggle } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { showMistake } from "@/lib/showMistake";
import { day, eventDays, many, money, toCents, TODAY } from "../lib";
import { useSaving } from "../live/saving";
import { MoneyField } from "../parts/MoneyField";
import { useEv } from "../parts/useEv";
import { held, sold } from "../stats";
import type { Tier } from "../types";
import { addTicket, deleteTicket, editTicket, type TierForm } from "./actions";

const digits = (s: string) => s.replace(/[^\d]/g, "");

export function TierSheet({
  tier,
  onClose,
}: {
  tier: Tier | null;
  onClose: () => void;
}) {
  const e = useEv();
  const days = eventDays(e);
  const used = tier ? sold(e, tier) + held(e, tier) : 0;
  const bought = tier ? sold(e, tier) : 0;
  const [name, setName] = useState(tier?.name ?? "");
  const [about, setAbout] = useState(tier?.about ?? "");
  const [price, setPrice] = useState<number | null>(tier?.price ?? null);
  const [capacity, setCapacity] = useState(tier ? String(tier.capacity) : "");
  const [group, setGroup] = useState((tier?.people ?? 1) > 1);
  const [people, setPeople] = useState(String(Math.max(2, tier?.people ?? 6)));
  const [perOrder, setPerOrder] = useState(String(tier?.perOrder ?? 8));
  const [timed, setTimed] = useState(!!(tier?.opens || tier?.closes));
  const [opens, setOpens] = useState(tier?.opens?.slice(0, 10) ?? "");
  const [closes, setCloses] = useState(tier?.closes?.slice(0, 10) ?? "");
  const [works, setWorks] = useState<string[]>(tier?.days ?? days);
  const [selling, setSelling] = useState(!tier?.paused);
  const [hidden, setHidden] = useState(!!tier?.hidden);
  const [deleting, setDeleting] = useState(false);
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useSaving();
  // As it was when they opened it, to tell what they changed from what somebody else did meanwhile.
  const [was] = useState(tier);

  const n = Number(capacity);
  const bad = {
    name: !name.trim() ? "Name the ticket, for example General" : undefined,
    price: price === null ? "Enter a price, or 0 if it’s free" : undefined,
    capacity: !n
      ? "How many can you sell?"
      : !LIVE && n < used
        ? `${many(used, "ticket")} already sold or held. Set it to ${used} or more`
        : n > 200_000
          ? "200,000 is the most"
          : undefined,
    people: group && Number(people) > 50 ? "50 is the most" : undefined,
    perOrder: Number(perOrder) > 50 ? "50 is the most" : undefined,
    closes:
      timed && opens && closes && closes < opens
        ? "This is before it opens"
        : undefined,
    works:
      days.length > 1 && !works.length ? "Choose at least one day" : undefined,
  };
  /** A sale window can have a time on it. Leave it alone unless they pick another day. */
  const at = (was: string | null | undefined, now: string) =>
    !timed || !now ? null : was?.slice(0, 10) === now ? was : now;
  const save = async () => {
    setTried(true);
    showMistake();
    if (Object.values(bad).some(Boolean)) return;
    const next: TierForm = {
      name: name.trim(),
      about: about.trim(),
      price: price ?? 0,
      capacity: n,
      people: group ? Math.max(2, Number(people)) : 1,
      perOrder: Math.max(1, Number(perOrder) || 1),
      opens: at(was?.opens, opens),
      closes: at(was?.closes, closes),
      days: works,
      paused: !selling,
      ...(LIVE && { hidden }),
    };
    if (
      await run(
        () => (was ? editTicket(e, was, next) : addTicket(e, next)),
        was ? "Ticket saved" : `${next.name} added`,
      )
    )
      onClose();
  };
  const remove = async () => {
    if (tier && (await run(() => deleteTicket(e, tier.id), "Ticket deleted")))
      onClose();
  };
  const err = (k: keyof typeof bad) => (tried ? bad[k] : undefined);

  // Deleting a real one can't be undone, so it asks.
  if (deleting)
    return (
      <Confirm
        open
        onClose={() => setDeleting(false)}
        title={`Delete ${tier?.name}?`}
        action="Delete ticket"
        danger
        busy={busy}
        onConfirm={remove}
      >
        It leaves your page straight away, with any you’ve held back and its
        waiting list.
        {error && (
          <div className="mt-4 text-(--text)">
            <FormAlert message={error} />
          </div>
        )}
      </Confirm>
    );
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={tier ? tier.name : "New ticket"}
      actions={
        <>
          <Btn busy={busy} onClick={save}>
            {tier ? "Save ticket" : "Add ticket"}
          </Btn>
          {tier && !bought && (
            <Btn kind="ghost" onClick={LIVE ? () => setDeleting(true) : remove}>
              Delete
            </Btn>
          )}
        </>
      }
    >
      <div className="k-form ev-form gap-5!">
        <Field
          label="Name"
          value={name}
          onChange={(x) => setName(x.target.value)}
          error={err("name")}
          placeholder="General"
          autoComplete="off"
        />
        <Field
          label="What they get"
          value={about}
          onChange={(x) => setAbout(x.target.value)}
          placeholder="Entry any time before 5am"
          autoComplete="off"
        />
        <div className="k-two items-start">
          <MoneyField
            label="Price"
            currency={e.currency}
            value={price}
            onValue={setPrice}
            error={err("price")}
            hint={
              bought && price !== tier?.price
                ? "Tickets already sold keep the price they paid"
                : price
                  ? `Buyers see ${money(price, e.currency)}, plus the service fee`
                  : price === 0
                    ? "Buyers see Free"
                    : undefined
            }
          />
          <Field
            label="How many"
            inputMode="numeric"
            value={capacity}
            onChange={(x) => setCapacity(digits(x.target.value))}
            error={err("capacity")}
            hint={used ? `${used} sold or held so far` : undefined}
          />
        </div>
        <Toggle
          title="One ticket lets in a group"
          note="For tables, crews and families. Each person still gets their own code."
          on={group}
          onChange={setGroup}
          disabled={bought > 0}
        />
        {group && (
          <Field
            label="People on each ticket"
            inputMode="numeric"
            value={people}
            onChange={(x) => setPeople(digits(x.target.value))}
            disabled={bought > 0}
            error={err("people")}
            hint={
              bought
                ? "Fixed, because some are already sold"
                : `Works out at ${money(toCents((price ?? 0) / Math.max(2, Number(people) || 2)), e.currency)} each`
            }
          />
        )}
        <Toggle
          title="Sell it for a limited time"
          note="For early birds, or a ticket that opens later"
          on={timed}
          onChange={setTimed}
        />
        {timed && (
          <div className="k-two items-start">
            <Field
              label="Opens"
              type="date"
              value={opens}
              onChange={(x) => setOpens(x.target.value)}
              hint="Leave empty to open now"
            />
            <Field
              label="Closes at midnight on"
              type="date"
              min={opens || TODAY}
              max={days[0]}
              value={closes}
              onChange={(x) => setCloses(x.target.value)}
              error={err("closes")}
              hint="It also ends when it sells out"
            />
          </div>
        )}
        {days.length > 1 && (
          <div className="grid gap-3">
            <span className="k-legend">Works on</span>
            <Pills
              label="Works on"
              value={works}
              onPick={(d) =>
                setWorks((w) =>
                  w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort(),
                )
              }
              items={days.map((d) => ({ id: d, name: day(d) }))}
            />
            {err("works") && (
              <span className="text-[14px] font-semibold text-(--bad)">
                {bad.works}
              </span>
            )}
          </div>
        )}
        <Field
          label="Most one person can buy"
          inputMode="numeric"
          value={perOrder}
          onChange={(x) => setPerOrder(digits(x.target.value))}
          error={err("perOrder")}
        />
        {LIVE && (
          <Toggle
            title="Hide it until someone types a code"
            note={
              hidden
                ? "It isn’t on your page. Make the code that shows it under Codes."
                : "For members, partners or a presale"
            }
            on={hidden}
            onChange={setHidden}
          />
        )}
        {tier && (
          <Toggle
            title="People can buy this ticket"
            note={
              selling
                ? "Turn off to stop new sales. Sold tickets still work."
                : "Paused. It shows on your page as not available."
            }
            on={selling}
            onChange={setSelling}
          />
        )}
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}
