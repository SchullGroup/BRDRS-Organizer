import { useState } from "react";
import { LIVE } from "@/config/env";
import { FormAlert } from "@/components/ui/FormAlert";
import { eventPath } from "@/config/navigation";
import { api } from "@/services/api/client";
import {
  Btn,
  Card,
  Confirm,
  Empty,
  Field,
  Lines,
  Notice,
  Page,
  PickOne,
  Pills,
  SearchBox,
  Select,
  Sheet,
  Status,
  Table,
  Tabs,
  TextArea,
  Timeline,
  Toggle,
} from "@/kit/kit";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/kit/toast";
import { downloadCsv, downloadCsvText } from "@/lib/csv";
import { showMistake } from "@/lib/showMistake";
import {
  addDays,
  daysTo,
  many,
  money,
  newId,
  num,
  pct,
  shortDay,
  TODAY,
  useShow,
  useTitle,
} from "../lib";
import { bandAt } from "../live/load";
import { may } from "../live/may";
import { tap, useSaving } from "../live/saving";
import { PHOTOS } from "../media";
import { Meter, PhotoPick } from "../parts/bits";
import { MoneyField } from "../parts/MoneyField";
import { Off } from "../parts/Off";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import { costume, isOver, owes, taken } from "../stats";
import { SIZES } from "../make";
import type { CostumeTier, Ev, MasSection, Masquerader } from "../types";
import {
  handOver,
  release,
  remind as sendReminders,
  RULES,
  saveRules,
  saveSection,
} from "./bandActions";

const TABS = ["sections", "people", "owing", "payments", "rules"] as const;
const digits = (s: string) => s.replace(/\D/g, "");
const sum = (stock: CostumeTier["stock"]) =>
  Object.values(stock).reduce<number>((n, x) => n + (x ?? 0), 0);
const made = (t: CostumeTier) => sum(t.stock);
/** How many are spoken for, counting any being paid for right now. */
const gone = (e: Ev, s: MasSection, t: CostumeTier, z?: string) =>
  !t.taken ? taken(e, s.id, t.id, z) : z ? (t.taken[z] ?? 0) : sum(t.taken);
/** A band names its own sizes. */
const sizesOf = (e: Ev) => (LIVE ? (e.band ?? RULES).sizes : SIZES);
/** The event, in the money its band charges in. */
function useBand() {
  const e = useEv();
  return { ...e, currency: e.band?.currency ?? e.currency };
}
/** The band's owner and managers change what it sells. Finance looks after who has paid. */
const mayChange = (e: Ev) =>
  !e.masBand || ["owner", "manager"].includes(e.masBand.role ?? "");

function SectionRow({ s, onOpen }: { s: MasSection; onOpen: () => void }) {
  const e = useBand();
  const total = s.tiers.reduce((n, t) => n + made(t), 0);
  const sold = s.tiers.reduce((n, t) => n + gone(e, s, t), 0);
  return (
    <article className="ev-mas">
      <img src={s.img || PHOTOS.road} alt="" />
      <div>
        <header>
          <div>
            <h2>{s.name}</h2>
            <p>{s.about}</p>
          </div>
          <Status tone={!s.open ? "plain" : sold >= total ? "info" : "good"}>
            {!s.open
              ? "Closed"
              : sold >= total
                ? "Sold out"
                : `${many(total - sold, "costume")} left`}
          </Status>
        </header>
        {s.tiers.map((t) => (
          <div key={t.id} className="tier">
            <p>
              <b>{t.name}</b>
              <span>
                {money(t.price, e.currency)},{" "}
                {t.deposit
                  ? `${money(t.deposit, e.currency)} to hold it`
                  : "all paid at once"}
              </span>
            </p>
            <ul aria-label={`${t.name} sizes`}>
              {sizesOf(e)
                .filter((z) => t.stock[z])
                .map((z) => {
                  const have = t.stock[z] ?? 0;
                  const left = Math.max(0, have - gone(e, s, t, z));
                  return (
                    <li
                      key={z}
                      data-low={
                        left === 0 ? "none" : left <= 2 ? "low" : undefined
                      }
                    >
                      <small>{z}</small>
                      <b>{left ? left : "Gone"}</b>
                      <Meter
                        value={have - left}
                        max={have}
                        label={`${pct(have - left, have)}% of size ${z} taken`}
                      />
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
        {mayChange(e) && (
          <Btn
            small
            kind="soft"
            className="justify-self-start"
            onClick={onOpen}
          >
            Edit section
          </Btn>
        )}
      </div>
    </article>
  );
}

const newTier = (e: Ev): CostumeTier => ({
  id: newId(),
  name: "",
  includes: "",
  price: 0,
  deposit: 0,
  stock: Object.fromEntries(
    ["S", "M", "L"]
      .filter((z) => !LIVE || sizesOf(e).includes(z))
      .map((z) => [z, 10]),
  ),
});
function SectionSheet({
  section,
  onClose,
}: {
  section: MasSection | null;
  onClose: () => void;
}) {
  const e = useBand();
  const { busy, error, run } = useSaving();
  const [s, setS] = useState<MasSection>(
    section ?? {
      id: newId(),
      name: "",
      about: "",
      img: PHOTOS.road,
      open: true,
      tiers: [newTier(e)],
    },
  );
  const [tried, setTried] = useState(false);
  const tier = (id: string, change: Partial<CostumeTier>) =>
    setS((x) => ({
      ...x,
      tiers: x.tiers.map((t) => (t.id === id ? { ...t, ...change } : t)),
    }));
  const wrong = (t: CostumeTier) => ({
    name: !t.name.trim() ? "Name it, for example Frontline" : undefined,
    price: !t.price ? "Enter the full price" : undefined,
    deposit: t.deposit > t.price ? "More than the price" : undefined,
    stock:
      sizesOf(e)
        .map((z) =>
          gone(e, s, t, z) > (t.stock[z] ?? 0)
            ? `${gone(e, s, t, z)} people already have size ${z}`
            : null,
        )
        .find(Boolean) ?? undefined,
  });
  const save = async () => {
    setTried(true);
    showMistake();
    if (
      !s.name.trim() ||
      s.tiers.some((t) => Object.values(wrong(t)).some(Boolean))
    )
      return;
    const ok = await run(
      () => saveSection(e, s, section),
      section ? "Section saved" : `${s.name} added`,
    );
    if (ok) onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={section ? section.name : "New section"}
      actions={
        <Btn busy={busy} onClick={save}>
          {section ? "Save section" : "Add section"}
        </Btn>
      }
    >
      <div className="k-form gap-5!">
        <Field
          label="Section name"
          value={s.name}
          onChange={(x) => setS({ ...s, name: x.target.value })}
          error={
            tried && !s.name.trim() ? "Give the section a name" : undefined
          }
        />
        <TextArea
          label="One line about it"
          value={s.about}
          onChange={(x) => setS({ ...s, about: x.target.value })}
        />
        <div className="grid gap-3">
          <span className="k-legend">Photo</span>
          <PhotoPick value={s.img} onPick={(img) => setS({ ...s, img })} />
        </div>
        {s.tiers.map((t, i) => {
          const bad = tried
            ? wrong(t)
            : {
                name: undefined,
                price: undefined,
                deposit: undefined,
                stock: undefined,
              };
          return (
            <fieldset key={t.id} className="ev-set">
              <legend>{t.name || `Costume ${i + 1}`}</legend>
              <div className="k-two items-start">
                <Field
                  label="Name"
                  value={t.name}
                  onChange={(x) => tier(t.id, { name: x.target.value })}
                  error={bad.name}
                />
                <Field
                  label="Includes"
                  value={t.includes}
                  onChange={(x) => tier(t.id, { includes: x.target.value })}
                />
                <MoneyField
                  label="Full price"
                  currency={e.currency}
                  value={t.price || null}
                  onValue={(n) => tier(t.id, { price: n ?? 0 })}
                  error={bad.price}
                />
                <MoneyField
                  label="Deposit"
                  currency={e.currency}
                  value={t.deposit || null}
                  onValue={(n) => tier(t.id, { deposit: n ?? 0 })}
                  error={bad.deposit}
                  hint="Leave empty to take it all at once"
                />
              </div>
              <div className="ev-sizes">
                {sizesOf(e)
                  .filter(
                    (z) =>
                      (e.band ?? RULES).sizes.includes(z) || gone(e, s, t, z),
                  )
                  .map((z) => (
                    <Field
                      key={z}
                      label={z}
                      aria-label={`Size ${z}, how many you can make`}
                      inputMode="numeric"
                      value={t.stock[z] ?? ""}
                      placeholder="0"
                      onChange={(x) =>
                        tier(t.id, {
                          stock: {
                            ...t.stock,
                            [z]: Number(digits(x.target.value)) || undefined,
                          },
                        })
                      }
                    />
                  ))}
              </div>
              {bad.stock ? (
                <p className="text-[14px] font-semibold text-(--bad)">
                  {bad.stock}
                </p>
              ) : (
                <p className="k-soft text-[14px]">
                  {num(made(t))} in all. Change which sizes you make under Your
                  rules.
                </p>
              )}
              {s.tiers.length > 1 && !gone(e, s, t) && (
                <Btn
                  small
                  kind="ghost"
                  className="justify-self-start"
                  onClick={() =>
                    setS({ ...s, tiers: s.tiers.filter((o) => o.id !== t.id) })
                  }
                >
                  Remove
                </Btn>
              )}
            </fieldset>
          );
        })}
        <Btn
          kind="soft"
          onClick={() => setS({ ...s, tiers: [...s.tiers, newTier(e)] })}
        >
          Add another costume
        </Btn>
        <Toggle
          title="People can join this section"
          on={s.open}
          onChange={(open) => setS({ ...s, open })}
        />
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

/** Everyone in costume, with the counts and the list a maker needs. */
function People() {
  const e = useBand();
  const [q, setQ] = useState("");
  const [section, setSection] = useState("all");
  const [all, setAll] = useState(false);
  const [owing, setOwing] = useState<Masquerader | null>(null);
  const inAll = e.masquerade.filter((m) => !m.released);
  const got = inAll.filter((m) => m.collected).length;
  const hand = (m: Masquerader, collected: boolean) =>
    tap(
      () => handOver(e, m, collected),
      collected
        ? `${m.name} has their costume`
        : `${m.name}’s costume is back with you`,
    );
  const sectionOf = (m: Masquerader) =>
    e.sections.find((s) => s.id === m.section)?.name ?? "";
  const rows = inAll
    .filter(
      (m) =>
        (section === "all" || m.section === section) &&
        `${m.name} ${m.email}`.toLowerCase().includes(q.toLowerCase().trim()),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const save = () =>
    tap(async () => {
      if (e.masBand)
        return downloadCsvText(
          `${e.masBand.entryId}-costumes.csv`,
          await api.getText(`${bandAt(e.masBand)}/orders.csv`, {
            query: { for: "band" },
          }),
        );
      downloadCsv(`${e.id}-costumes.csv`, [
        [
          "Name",
          "Email",
          "Section",
          "Costume",
          "Size",
          `Paid (${e.currency})`,
          `Owes (${e.currency})`,
          "Collected",
        ],
        ...inAll.map((m) => [
          m.name,
          m.email,
          sectionOf(m),
          costume(e, m)?.name ?? "",
          m.size,
          m.paid,
          owes(e, m),
          m.collected ? "Yes" : "No",
        ]),
      ]);
    }, "Costume list exported");
  if (!inAll.length)
    return (
      <Empty title="Nobody in costume yet">
        People show here with their size once they’ve paid their deposit.
      </Empty>
    );
  return (
    <>
      <Card
        title="What to make"
        note="By size, for everyone who has paid a deposit or more"
        action={
          <Btn small kind="soft" onClick={save}>
            Export the list
          </Btn>
        }
      >
        <Lines
          rows={e.sections.flatMap((s) =>
            s.tiers
              .filter((t) => taken(e, s.id, t.id))
              .map((t) => ({
                label: `${s.name}, ${t.name}`,
                value: sizesOf(e)
                  .filter((z) => taken(e, s.id, t.id, z))
                  .map((z) => `${taken(e, s.id, t.id, z)}\u00a0${z}`)
                  .join(", "),
              })),
          )}
          total={{ label: "In all", value: many(inAll.length, "costume") }}
        />
      </Card>
      <div className="k-bar">
        <SearchBox label="Search by name or email" value={q} onChange={setQ} />
        <div className="ev-inline">
          <Select
            label="Section"
            value={section}
            onChange={(x) => setSection(x.target.value)}
          >
            <option value="all">Every section</option>
            {e.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <span className="k-soft">
          {num(got)} of {num(inAll.length)} collected
        </span>
      </div>
      {rows.length ? (
        <div className="k-card flush">
          <Table
            label="People in costume"
            rows={all ? rows : rows.slice(0, 12)}
            keyOf={(m) => m.id}
            columns={[
              {
                head: "Name",
                cell: (m) => (
                  <>
                    <b>{m.name}</b>
                    <small>{m.email}</small>
                  </>
                ),
              },
              {
                head: "Costume",
                cell: (m) => `${sectionOf(m)}, ${costume(e, m)?.name}`,
              },
              { head: "Size", cell: (m) => m.size },
              {
                head: "Payment",
                cell: (m) =>
                  owes(e, m) ? (
                    <Status tone="warn">
                      Owes {money(owes(e, m), e.currency)}
                    </Status>
                  ) : (
                    <Status tone="good">Paid in full</Status>
                  ),
              },
              {
                head: "Collected",
                cell: (m) => (
                  <Switch
                    aria-label={`${m.name} has collected their costume`}
                    checked={!!m.collected}
                    onCheckedChange={(on) =>
                      on && owes(e, m) ? setOwing(m) : void hand(m, on)
                    }
                  />
                ),
                end: true,
              },
            ]}
          />
          {!all && rows.length > 12 && (
            <div className="k-more">
              <span>12 of {num(rows.length)}</span>
              <Btn small kind="soft" onClick={() => setAll(true)}>
                Show all
              </Btn>
            </div>
          )}
        </div>
      ) : (
        <p className="k-soft">Nobody matches that.</p>
      )}
      <Confirm
        open={!!owing}
        onClose={() => setOwing(null)}
        title={`Hand over ${owing?.name}’s costume?`}
        action="Yes, they have it"
        onConfirm={() => {
          if (owing) void hand(owing, true);
          setOwing(null);
        }}
      >
        They still owe {owing && money(owes(e, owing), e.currency)}. They stay
        on the list of who owes until they’ve paid.
      </Confirm>
    </>
  );
}

function Owing() {
  const e = useBand();
  const [q, setQ] = useState("");
  const [section, setSection] = useState("all");
  const [open, setOpen] = useState<Masquerader | null>(null);
  const [all, setAll] = useState(false);
  const owing = e.masquerade.filter((m) => owes(e, m) > 0);
  // A real one can be told again the next day.
  const asked = (m: Masquerader) =>
    m.remindedOn ? m.remindedOn >= TODAY : !!m.reminded;
  const unasked = owing.filter((m) => !asked(m));
  const total = owing.reduce((n, m) => n + owes(e, m), 0);
  const rows = owing
    .filter(
      (m) =>
        (section === "all" || m.section === section) &&
        `${m.name} ${m.email}`.toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) => owes(e, b) - owes(e, a));
  const nameOf = (m: Masquerader) =>
    `${e.sections.find((s) => s.id === m.section)?.name}, ${costume(e, m)?.name}`;
  const { busy, error, run, clear } = useSaving();
  const remind = (list: Masquerader[]) =>
    tap(async () => {
      const sent = await sendReminders(e, list);
      toast(
        sent
          ? `${many(sent, "reminder")} sent`
          : "They’ve had one today already. You can send another tomorrow",
      );
    });
  const [letting, setLetting] = useState(false);
  // They have until the end of that day to pay.
  const late = !LIVE || (!!e.balanceDue && e.balanceDue < TODAY);
  const letGo = async (m: Masquerader) => {
    const said = `Costume released. Size ${m.size} is back on sale`;
    if (!(await run(() => release(e, m)))) return;
    toast(
      said,
      LIVE
        ? undefined
        : { label: "Undo", run: () => void release(e, m, false) },
    );
    setLetting(false);
    setOpen(null);
  };
  const live = open && e.masquerade.find((m) => m.id === open.id);
  if (!owing.length)
    return (
      <Empty title="Everyone has paid" mood="happy">
        No balances are outstanding. New deposits show up here.
      </Empty>
    );
  return (
    <>
      <div className="ev-owed">
        <p>
          <b>{money(total, e.currency)}</b>
          <span>still to come from {many(owing.length, "masquerader")}</span>
        </p>
        {unasked.length ? (
          <Btn onClick={() => remind(unasked)}>
            Remind {unasked.length === owing.length ? "all " : "the other "}
            {num(unasked.length)}
          </Btn>
        ) : (
          <Status tone="good">Everyone reminded</Status>
        )}
      </div>
      <div className="k-bar">
        <SearchBox label="Search by name or email" value={q} onChange={setQ} />
        <div className="ev-inline">
          <Select
            label="Section"
            value={section}
            onChange={(x) => setSection(x.target.value)}
          >
            <option value="all">Every section</option>
            {e.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="k-card flush">
        <Table
          label="Masqueraders who owe a balance"
          rows={all ? rows : rows.slice(0, 12)}
          keyOf={(m) => m.id}
          onOpen={setOpen}
          columns={[
            {
              head: "Name",
              cell: (m) => (
                <>
                  <b>{m.name}</b>
                  <small>{m.email}</small>
                </>
              ),
            },
            { head: "Costume", cell: (m) => `${nameOf(m)}, ${m.size}` },
            { head: "Paid", cell: (m) => money(m.paid, e.currency), end: true },
            {
              head: "Owes",
              cell: (m) => <b>{money(owes(e, m), e.currency)}</b>,
              end: true,
            },
            {
              head: "",
              cell: (m) =>
                asked(m) ? (
                  <span className="k-soft">Reminded</span>
                ) : (
                  <Btn small kind="soft" onClick={() => remind([m])}>
                    Remind
                  </Btn>
                ),
              end: true,
            },
          ]}
        />
        {!all && rows.length > 12 && (
          <div className="k-more">
            <span>12 of {num(rows.length)}</span>
            <Btn small kind="soft" onClick={() => setAll(true)}>
              Show all
            </Btn>
          </div>
        )}
      </div>
      <Sheet
        open={!!live}
        onClose={() => setOpen(null)}
        side
        title={live?.name ?? ""}
        actions={
          live && (
            <>
              <Btn onClick={() => remind([live])}>
                {live.reminded ? "Remind again" : "Send a reminder"}
              </Btn>
              {!live.collected && late && (
                <Btn
                  kind="ghost"
                  onClick={() => (LIVE ? setLetting(true) : void letGo(live))}
                >
                  Release costume
                </Btn>
              )}
            </>
          )
        }
      >
        {live && (
          <div className="ev-gap">
            <Lines
              rows={[
                { label: "Costume", value: nameOf(live) },
                { label: "Size", value: live.size },
                { label: "Email", value: live.email },
                {
                  label: live.total
                    ? "In all, with extras and fees"
                    : "Full price",
                  value: money(
                    live.total ?? costume(e, live)?.price ?? 0,
                    e.currency,
                  ),
                },
                { label: "Paid so far", value: money(live.paid, e.currency) },
              ]}
              total={{
                label: "Still owes",
                value: money(owes(e, live), e.currency),
              }}
            />
            <Timeline
              items={[
                { title: "Deposit paid", state: "done" },
                ...(live.reminded
                  ? [
                      {
                        title: "Reminder sent",
                        note: live.reminded,
                        state: "done" as const,
                      },
                    ]
                  : []),
                {
                  title: "Balance due",
                  note: e.balanceDue ? shortDay(e.balanceDue) : "No date set",
                  state: "now",
                },
                {
                  title: "Costume collected",
                  state: live.collected ? "done" : undefined,
                },
              ]}
            />
            {LIVE && !live.collected && !late && (
              <p className="k-soft leading-relaxed">
                {e.balanceDue
                  ? `They have until ${shortDay(e.balanceDue)} to pay. After that you can put the costume back on sale.`
                  : "Set a payment date first. Once it has gone you can put the costume back on sale."}
              </p>
            )}
            {!LIVE && !live.collected && (
              <Notice tone="warn" title="Releasing gives up the costume">
                It goes back on sale straight away.{" "}
                {(e.band ?? RULES).depositBack
                  ? "Your rules say the deposit goes back to them if they pull out before the balance is due."
                  : "Your rules say the deposit isn’t returned."}
              </Notice>
            )}
          </div>
        )}
      </Sheet>
      <Confirm
        open={letting && !!live}
        onClose={() => {
          setLetting(false);
          clear();
        }}
        title={`Release ${live?.name}’s costume?`}
        action="Release costume"
        danger
        busy={busy}
        onConfirm={() => live && void letGo(live)}
      >
        It goes back on sale straight away, and you can’t undo it. The deposit
        isn’t returned. Anything they paid above it goes back to them.
        <div className="mt-3">
          <FormAlert message={error} />
        </div>
      </Confirm>
    </>
  );
}

const place = (z: string) => {
  const at = SIZES.findIndex((s) => s === z || s === `${z}L`);
  return at < 0 ? SIZES.length : at;
};
/** The usual sizes and any of the band's own, smallest first. "2X" and "2XL" are the same size, so it's only here once. */
const everySize = (own: string[]) =>
  [
    ...own,
    ...SIZES.filter((z) => !own.some((o) => o === z || `${o}L` === z)),
  ].sort((a, b) => place(a) - place(b));
/** What the band decides for itself. Everyone sees it before they pay. */
function Rules() {
  const e = useBand();
  const { busy, error, run } = useSaving();
  const saved = e.band ?? RULES;
  const [r, setR] = useState(saved);
  // The road isn't always the day of the event, so the backend checks against the Carnival's own dates.
  const last = LIVE ? undefined : e.start?.slice(0, 10);
  const sizes = everySize(saved.sizes);
  const inUse = sizes.filter((z) =>
    e.masquerade.some((m) => !m.released && m.size === z),
  );
  const bad = {
    sizes: !r.sizes.length ? "Pick at least one size" : undefined,
    by: !r.sizesBy
      ? "Choose a day"
      : r.sizesBy !== saved.sizesBy && daysTo(r.sizesBy) < 1
        ? "Choose a day after today"
        : last && r.sizesBy > last
          ? "This is after the event starts"
          : undefined,
  };
  const same = JSON.stringify(r) === JSON.stringify(saved);
  return (
    <div className="ev-two">
      <Card
        title="Sizes"
        note="Only you know what you can make, so you set this."
      >
        <div className="k-form gap-6!">
          <div className="grid gap-3">
            <span className="k-legend">Sizes you make</span>
            <Pills
              label="Sizes you make"
              value={r.sizes}
              onPick={(z) => {
                if (inUse.includes(z) && r.sizes.includes(z))
                  return toast(`Someone already has size ${z}`);
                setR((x) => ({
                  ...x,
                  sizes: sizes.filter((o) =>
                    o === z ? !x.sizes.includes(z) : x.sizes.includes(o),
                  ),
                }));
              }}
              items={sizes.map((z) => ({ id: z, name: z }))}
            />
            {bad.sizes && (
              <p
                role="alert"
                className="text-[14px] font-semibold text-(--bad)"
              >
                {bad.sizes}
              </p>
            )}
          </div>
          <Field
            label="Last day to pick or change a size"
            type="date"
            max={last}
            value={r.sizesBy ?? ""}
            onChange={(x) =>
              setR((o) => ({ ...o, sizesBy: x.target.value || null }))
            }
            error={same ? undefined : bad.by}
            hint="Leave yourself time to order fabric"
          />
        </div>
      </Card>
      <Card
        title="If someone pulls out"
        note="It’s up to you. People see this before they pay a deposit."
      >
        <PickOne
          label="What happens to a deposit"
          value={r.depositBack ? "back" : "keep"}
          onPick={(x) => setR((o) => ({ ...o, depositBack: x === "back" }))}
          items={[
            {
              id: "keep",
              title: "The deposit isn’t returned",
              note: "It covers what you’ve already spent on their costume",
            },
            {
              id: "back",
              title: "They get their deposit back",
              note: e.balanceDue
                ? `As long as it’s by ${shortDay(e.balanceDue)}, when the balance is due`
                : "As long as it’s before the balance is due",
            },
          ]}
        />
      </Card>
      {LIVE && (
        <Card
          title="Sign-ups"
          note="Nobody can order a costume until you open these."
        >
          <Toggle
            title="People can sign up"
            note={
              !e.balanceDue
                ? "Choose when the balance is due under Payment dates first"
                : undefined
            }
            on={!!r.isOpen}
            disabled={!r.isOpen && !e.balanceDue}
            onChange={(isOpen) => setR((o) => ({ ...o, isOpen }))}
          />
        </Card>
      )}
      <div className="grid justify-items-start gap-4">
        <Btn
          busy={busy}
          disabled={same || !!bad.sizes || !!bad.by}
          onClick={() =>
            run(() => saveRules(e, { band: r }), "Your rules are saved")
          }
        >
          Save your rules
        </Btn>
        <FormAlert message={error} />
      </div>
    </div>
  );
}

function Payments() {
  const e = useBand();
  const { busy, error, run } = useSaving();
  const [due, setDue] = useState(e.balanceDue ?? "");
  const last = LIVE ? undefined : e.start?.slice(0, 10);
  const bad = !due
    ? "Choose a day"
    : daysTo(due) < 1
      ? "Choose a day after today"
      : last && due > last
        ? "This is after the event starts"
        : undefined;
  return (
    <div className="ev-two">
      <Card title="When people pay">
        <div className="k-form gap-6!">
          <Timeline
            items={[
              {
                title: "Today: deposit",
                note: "Paid when someone picks a costume. It holds their size.",
                state: "done",
              },
              {
                title:
                  due && !bad
                    ? `${shortDay(addDays(due, -7))}: first reminder`
                    : "First reminder",
                note: "Email and push, 7 days before",
              },
              {
                title:
                  due && !bad
                    ? `${shortDay(addDays(due, -1))}: last reminder`
                    : "Last reminder",
                note: "Email and push, the day before",
              },
              {
                title:
                  due && !bad ? `${shortDay(due)}: balance due` : "Balance due",
                note: "Anyone who hasn’t paid moves to the top of Who owes",
                state: "now",
              },
            ]}
          />
          {mayChange(e) && (
            <>
              <Field
                label="Balance due by"
                type="date"
                max={last}
                value={due}
                onChange={(x) => setDue(x.target.value)}
                error={bad}
                hint="Leave yourself time to make and hand out costumes"
              />
              <Btn
                className="justify-self-start"
                busy={busy}
                disabled={!!bad || due === e.balanceDue}
                onClick={() =>
                  run(
                    () => saveRules(e, { balanceDue: due }),
                    LIVE && !e.balanceDue
                      ? "Due date saved"
                      : "Due date saved. Everyone who owes has been told",
                  )
                }
              >
                Save due date
              </Btn>
              <FormAlert message={error} />
            </>
          )}
        </div>
      </Card>
      <Card title="Money in">
        <Lines
          rows={[
            {
              label: "People in costume",
              value: num(e.masquerade.filter((m) => !m.released).length),
            },
            {
              label: "Paid in full",
              value: num(
                e.masquerade.filter((m) => !m.released && owes(e, m) === 0)
                  .length,
              ),
            },
            {
              label: "Collected",
              value: money(
                e.masquerade.reduce((n, m) => n + m.paid, 0),
                e.currency,
              ),
            },
          ]}
          total={{
            label: "Still to come",
            value: money(
              e.masquerade.reduce((n, m) => n + owes(e, m), 0),
              e.currency,
            ),
          }}
        />
      </Card>
    </div>
  );
}

export function Costumes() {
  const e = useBand();
  useTitle(`Costumes, ${e.name}`);
  const empty = useShow() === "empty";
  const { tab: asked, pick, adding, add, close } = useTab(TABS);
  const tab = asked === "rules" && !mayChange(e) ? "sections" : asked;
  const [open, setOpen] = useState<string | null>(null);
  const sections = empty ? [] : e.sections;
  const section = sections.find((s) => s.id === open) ?? null;
  const sheet = (section || adding) && mayChange(e) && (
    <SectionSheet
      key={section?.id ?? "new"}
      section={section}
      onClose={() => {
        setOpen(null);
        if (adding) close();
      }}
    />
  );
  if (LIVE && !e.mas)
    return (
      <Page title="Costumes">
        {e.masBand ? (
          <Empty title={`These belong to ${e.masBand.name}`}>
            A band has its own team. Ask its owner to add you if you need to see
            who’s in costume.
          </Empty>
        ) : (
          <Empty
            title="No band on this event"
            actions={
              may(e, "run") && (
                <Btn to={eventPath(e.id, "details")}>Event details</Btn>
              )
            }
          >
            Once you choose your band in the event’s details, its costumes show
            here.
          </Empty>
        )}
      </Page>
    );
  if (!sections.length)
    return (
      <Page title="Costumes">
        <Empty
          title="No sections yet"
          actions={
            !isOver(e) && mayChange(e) && <Btn onClick={add}>Add a section</Btn>
          }
        >
          Each section has its own costumes, sizes and prices. People pay a
          deposit now and the rest by a date you choose.
        </Empty>
        {sheet}
      </Page>
    );
  return (
    <Page
      title="Costumes"
      actions={
        tab === "sections" &&
        !isOver(e) &&
        mayChange(e) && <Btn onClick={add}>New section</Btn>
      }
    >
      <Off e={e} />
      <Tabs
        label="Costumes"
        value={tab}
        onPick={pick}
        items={[
          { id: "sections", name: "Sections", count: sections.length },
          {
            id: "people",
            name: "In costume",
            count: e.masquerade.filter((m) => !m.released).length,
          },
          {
            id: "owing",
            name: "Who owes",
            count: e.masquerade.filter((m) => owes(e, m) > 0).length,
          },
          { id: "payments", name: "Payment dates" },
          ...(mayChange(e)
            ? [{ id: "rules" as const, name: "Your rules" }]
            : []),
        ]}
      />
      {tab === "sections" && (
        <div className="ev-gap">
          {sections.map((s) => (
            <SectionRow key={s.id} s={s} onOpen={() => setOpen(s.id)} />
          ))}
        </div>
      )}
      {tab === "people" && <People />}
      {tab === "owing" && <Owing />}
      {tab === "payments" && <Payments />}
      {tab === "rules" && <Rules />}
      {sheet}
    </Page>
  );
}
