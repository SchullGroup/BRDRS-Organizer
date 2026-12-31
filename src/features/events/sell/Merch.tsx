import { useRef, useState } from "react";
import { ImagePlus, Plus, X } from "lucide-react";
import {
  Btn,
  Confirm,
  Empty,
  Field,
  Lines,
  Page,
  Pills,
  SearchBox,
  Select,
  Sheet,
  Status,
  Table,
  Tabs,
  Toggle,
} from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { Switch } from "@/components/ui/Switch";
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { downloadCsv, downloadCsvText } from "@/lib/csv";
import { showMistake } from "@/lib/showMistake";
import { api } from "@/services/api/client";
import { money, newId, num, useShow, useTitle } from "../lib";
import { may } from "../live/may";
import { tap, useSaving } from "../live/saving";
import { ACCENTS } from "../media";
import { MerchArt } from "../parts/MerchArt";
import { MoneyField } from "../parts/MoneyField";
import { Off } from "../parts/Off";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import { isOver } from "../stats";
import type { MerchArt as Art, MerchItem, MerchSale } from "../types";
import { deleteItem, handOver, saveItem } from "./shop";

const ARTS: { id: Art; name: string }[] = [
  { id: "tee", name: "T-shirt" },
  { id: "cap", name: "Cap" },
  { id: "tote", name: "Tote" },
  { id: "towel", name: "Towel" },
  { id: "flask", name: "Flask" },
];
const SIZES = ["S", "M", "L", "XL", "2XL"];
/** Orders say a colour by its name, so no two on one thing can share it. */
const ownName = (others: string[]) => {
  let name = "Own colour";
  for (let n = 2; others.includes(name); n++) name = `Own colour ${n}`;
  return name;
};
/** Reserved ones are set aside like sold ones, and paid for later. */
const sold = (m: MerchItem) => (m.reserved ? "sold or reserved" : "sold");
const digits = (s: string) => Number(s.replace(/\D/g, ""));

function ItemSheet({
  item,
  onClose,
}: {
  item: MerchItem | null;
  onClose: () => void;
}) {
  const e = useEv();
  const accent = e.page.saved.accent;
  const [m, setM] = useState<MerchItem>(
    item ?? {
      id: newId(),
      name: "",
      note: "",
      art: "tee",
      price: 0,
      colours: [{ name: "Event colour", hex: accent }],
      sizes: ["S", "M", "L", "XL"],
      stock: 100,
      sold: 0,
      on: true,
    },
  );
  const [look, setLook] = useState(0);
  const sizes = [...new Set([...SIZES, ...(item?.sizes ?? [])])];
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useSaving();
  const edits = may(e, "page");
  const file = useRef<HTMLInputElement>(null);
  const bad = {
    name: !m.name.trim() ? "Name it" : undefined,
    price: !m.price ? "Enter a price" : undefined,
    stock:
      m.stock < m.sold
        ? `${m.sold} already ${sold(m)}`
        : !m.stock
          ? "Enter how many you have"
          : undefined,
  };
  const save = async () => {
    setTried(true);
    showMistake();
    if (Object.values(bad).some(Boolean)) return;
    const saved = await run(
      () => saveItem(e, item, { ...m, name: m.name.trim() }),
      item ? "Item saved" : `${m.name} added to your shop`,
    );
    if (saved) onClose();
  };
  const colour = m.colours[Math.min(look, m.colours.length - 1)] ?? {
    name: "Event colour",
    hex: accent,
  };
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={item ? item.name : "New item"}
      actions={
        edits && (
          <>
            <Btn busy={busy} onClick={save}>
              {item ? "Save item" : "Add to shop"}
            </Btn>
            {item && !item.sold && (
              <Btn kind="ghost" onClick={() => setAsking(true)}>
                Delete
              </Btn>
            )}
          </>
        )
      }
    >
      <fieldset disabled={!edits} className="k-form ev-form min-w-0 gap-5!">
        <div className="ev-artbox">
          <MerchArt
            art={m.art}
            photo={m.photo}
            colour={colour.hex}
            name={e.page.saved.title || e.name}
            label={`${m.name || "New item"} in ${colour.name}`}
          />
          <div className="k-acts mt-4 justify-center">
            <Btn small kind="soft" onClick={() => file.current?.click()}>
              <ImagePlus aria-hidden />
              {m.photo ? "Change the photo" : "Use your own photo"}
            </Btn>
            {m.photo && (
              <Btn
                small
                kind="ghost"
                onClick={() => setM({ ...m, photo: undefined })}
              >
                Use the drawing
              </Btn>
            )}
          </div>
          <input
            ref={file}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="Photo of the item"
            onChange={(x) => {
              const f = x.target.files?.[0];
              if (f) setM({ ...m, photo: URL.createObjectURL(f) });
              x.target.value = "";
            }}
          />
        </div>
        <Pills
          label="What is it?"
          value={m.art}
          onPick={(art) =>
            setM({
              ...m,
              art,
              sizes:
                art === "tee"
                  ? m.sizes.length
                    ? m.sizes
                    : ["S", "M", "L", "XL"]
                  : [],
            })
          }
          items={ARTS}
        />
        <Field
          label="Name"
          value={m.name}
          onChange={(x) => setM({ ...m, name: x.target.value })}
          maxLength={60}
          error={tried ? bad.name : undefined}
        />
        <Field
          label="One line about it"
          value={m.note}
          onChange={(x) => setM({ ...m, note: x.target.value })}
          maxLength={300}
        />
        <div className="grid gap-3">
          <span className="k-legend">Colours</span>
          <div className="ev-dots">
            {m.colours.map((c, i) => (
              <span key={c.hex + i} data-on={look === i ? "" : undefined}>
                <button
                  type="button"
                  style={{ background: c.hex }}
                  aria-label={`Show ${c.name}`}
                  aria-pressed={look === i}
                  onClick={() => setLook(i)}
                />
                {m.colours.length > 1 && (
                  <button
                    type="button"
                    className="off"
                    aria-label={`Remove ${c.name}`}
                    onClick={() => {
                      setM({
                        ...m,
                        colours: m.colours.filter((_, at) => at !== i),
                      });
                      setLook(0);
                    }}
                  >
                    <X aria-hidden />
                  </button>
                )}
              </span>
            ))}
            {m.colours.length < 5 &&
              ACCENTS.filter((a) => !m.colours.some((c) => c.hex === a.hex))
                .slice(0, 1)
                .map((a) => (
                  <button
                    key={a.hex}
                    type="button"
                    className="plus"
                    aria-label={`Add ${a.name}`}
                    onClick={() => {
                      setM({
                        ...m,
                        colours: [...m.colours, { name: a.name, hex: a.hex }],
                      });
                      setLook(m.colours.length);
                    }}
                  >
                    <Plus aria-hidden />
                  </button>
                ))}
            <label className="plus" title="Change this colour">
              <input
                type="color"
                aria-label={`Change ${colour.name}`}
                value={colour.hex}
                onChange={(x) => {
                  const own = {
                    name: ownName(
                      m.colours.filter((_, i) => i !== look).map((c) => c.name),
                    ),
                    hex: x.target.value,
                  };
                  setM({
                    ...m,
                    colours: m.colours.length
                      ? m.colours.map((c, i) => (i === look ? own : c))
                      : [own],
                  });
                }}
              />
              <span style={{ background: colour.hex }} />
            </label>
          </div>
        </div>
        {m.art === "tee" && (
          <div className="grid gap-3">
            <span className="k-legend">Sizes</span>
            <Pills
              label="Sizes"
              value={m.sizes}
              onPick={(z) =>
                setM({
                  ...m,
                  sizes: sizes.filter((o) =>
                    o === z ? !m.sizes.includes(z) : m.sizes.includes(o),
                  ),
                })
              }
              items={sizes.map((z) => ({ id: z, name: z }))}
            />
            {m.bySize && m.sold > 0 && (
              <p className="k-soft leading-relaxed">
                {m.reserved ? "Sold or reserved" : "Sold"} so far:{" "}
                {sizes
                  .filter((z) => m.bySize?.[z])
                  .map((z) => `${m.bySize?.[z]} in ${z}`)
                  .join(", ")}
                .
              </p>
            )}
          </div>
        )}
        <div className="k-two items-start">
          <MoneyField
            label="Price"
            currency={e.currency}
            value={m.price || null}
            onValue={(n) => setM({ ...m, price: n ?? 0 })}
            error={tried ? bad.price : undefined}
          />
          <Field
            label="How many you have"
            inputMode="numeric"
            value={m.stock || ""}
            onChange={(x) => setM({ ...m, stock: digits(x.target.value) })}
            error={tried ? bad.stock : undefined}
            hint={m.sold ? `${m.sold} ${sold(m)} so far` : undefined}
          />
        </div>
        <Toggle
          title="Show it in the shop"
          on={m.on}
          onChange={(on) => setM({ ...m, on })}
          disabled={!edits}
        />
        <FormAlert message={error} />
      </fieldset>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={`Delete ${item?.name}?`}
        action="Delete item"
        danger
        busy={busy}
        onConfirm={async () => {
          if (await run(() => deleteItem(e, m.id), "Item deleted")) onClose();
          else setAsking(false);
        }}
      >
        Nobody has bought one yet, so nothing else changes.
      </Confirm>
    </Sheet>
  );
}

/** Everything sold, person by person, to hand out at the stand. */
function Buyers() {
  const e = useEv();
  const [q, setQ] = useState("");
  const [item, setItem] = useState("all");
  const [all, setAll] = useState(false);
  const sales =
    e.bought ??
    e.merch.flatMap((m) =>
      (m.sales ?? []).map((s) => ({ ...s, item: m.id, what: m.name })),
    );
  const things = (all: MerchSale[]) =>
    num(all.reduce((n, s) => n + (s.qty ?? 1), 0));
  const rows = sales
    .filter(
      (s) =>
        (item === "all" || s.item === item) &&
        `${s.name} ${s.email}`.toLowerCase().includes(q.toLowerCase().trim()),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const hand = async (s: MerchSale, collected: boolean) => {
    if (!(await handOver(e, s, collected))) return;
    const what = s.paid === false ? "reservation" : s.what;
    toast(
      collected
        ? `${s.name} has their ${what}`
        : `${s.name}’s ${what} is back with you`,
    );
  };
  const save = () =>
    tap(async () => {
      if (LIVE)
        return downloadCsvText(
          `${e.slug}-merch.csv`,
          await api.getText(`/organiser/events/${e.id}/merch/sales.csv`),
        );
      downloadCsv(`${e.id}-merch.csv`, [
        ["Name", "Email", "Item", "Size", "Collected"],
        ...sales.map((s) => [
          s.name,
          s.email,
          s.what ?? "",
          s.size ?? "",
          s.collected ? "Yes" : "No",
        ]),
      ]);
    }, "Merch list exported");
  if (!sales.length)
    return (
      <Empty title="Nobody has bought anything yet">
        Everyone who buys from your shop shows here, with their size.
      </Empty>
    );
  return (
    <>
      <div className="k-bar">
        <SearchBox label="Search by name or email" value={q} onChange={setQ} />
        <div className="ev-inline">
          <Select
            label="Item"
            value={item}
            onChange={(x) => setItem(x.target.value)}
          >
            <option value="all">Every item</option>
            {e.merch.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>
        <Btn small kind="soft" onClick={save}>
          Export the list
        </Btn>
        <span className="k-soft">
          {things(sales.filter((s) => s.collected))} of {things(sales)}{" "}
          collected
        </span>
      </div>
      {rows.length ? (
        <div className="k-card flush">
          <Table
            label="Who bought what"
            rows={all ? rows : rows.slice(0, 12)}
            keyOf={(s) => s.id}
            columns={[
              {
                head: "Name",
                cell: (s) => (
                  <>
                    <b>{s.name}</b>
                    <small>{s.email}</small>
                  </>
                ),
              },
              {
                head: "Item",
                cell: (s) => (
                  <span>
                    {(s.qty ?? 1) > 1 ? `${s.what}, ${s.qty} of them` : s.what}
                    {s.paid === false && (
                      <small>
                        {s.collected
                          ? `Reserved as ${s.ref}`
                          : `Pays at your stand, ${s.ref}`}
                      </small>
                    )}
                  </span>
                ),
              },
              {
                head: "Size",
                cell: (s) =>
                  [s.size ?? "One size", s.colour].filter(Boolean).join(", "),
              },
              {
                head: "Collected",
                cell: (s) =>
                  may(e, "door") ? (
                    <Switch
                      aria-label={`${s.name} has collected their ${s.what}`}
                      checked={s.collected}
                      onCheckedChange={(on) => hand(s, on)}
                    />
                  ) : s.collected ? (
                    "Yes"
                  ) : (
                    "Not yet"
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
    </>
  );
}

export function Merch() {
  const e = useEv();
  useTitle(`Merch, ${e.name}`);
  const empty = useShow() === "empty";
  const [open, setOpen] = useState<string | null>(null);
  const items = empty ? [] : e.merch;
  const item = items.find((m) => m.id === open) ?? null;
  const edits = may(e, "page");
  const buyers = may(e, "people");
  const { tab, pick, adding, add, close } = useTab(
    buyers ? (["shop", "buyers"] as const) : (["shop"] as const),
  );
  // Prices change, so the backend adds up what people really paid.
  const takings =
    e.sums?.merch ?? items.reduce((n, m) => n + m.sold * m.price, 0);
  const reserved = items.reduce((n, m) => n + (m.reserved ?? 0), 0);
  const off = e.page.saved.off.includes("merch");
  return (
    <Page
      title="Merch"
      intro={
        items.length
          ? "People buy with their ticket or on the day, and collect at your stand."
          : undefined
      }
      actions={
        items.length > 0 &&
        tab === "shop" &&
        edits &&
        !isOver(e) && <Btn onClick={add}>New item</Btn>
      }
    >
      <Off e={e} />
      {items.length > 0 && buyers && (
        <Tabs
          label="Merch"
          value={tab}
          onPick={pick}
          items={[
            { id: "shop", name: "Shop", count: items.length },
            {
              id: "buyers",
              name: "Who bought what",
              count: items.reduce((n, m) => n + m.sold, 0),
            },
          ]}
        />
      )}
      {items.length > 0 && tab === "buyers" ? (
        <Buyers />
      ) : items.length ? (
        <>
          {off && (
            <div className="k-notice">
              <b>Your shop is hidden</b>
              <p>
                Turn on Merch in the page builder and it appears on your event
                page.
              </p>
            </div>
          )}
          <div className="ev-shop">
            {items.map((m) => {
              const left = m.stock - m.sold;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setOpen(m.id)}
                  data-off={m.on ? undefined : ""}
                >
                  <span className="art">
                    <MerchArt
                      art={m.art}
                      photo={m.photo}
                      colour={m.colours[0]?.hex ?? e.page.saved.accent}
                      name={e.page.saved.title || e.name}
                    />
                    {!m.on ? (
                      <Status>Hidden</Status>
                    ) : left <= 0 ? (
                      <Status tone="info">Sold out</Status>
                    ) : (
                      left < 15 && <Status tone="warn">{left} left</Status>
                    )}
                  </span>
                  <b>{m.name}</b>
                  <span className="nums">
                    <span>{money(m.price, e.currency)}</span>
                    <span>
                      {num(m.sold)} of {num(m.stock)} {sold(m)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="max-w-md">
            <Lines
              rows={[
                {
                  label: "Things sold",
                  value: num(items.reduce((n, m) => n + m.sold, 0) - reserved),
                },
                ...(reserved
                  ? [
                      {
                        label: "Reserved, to pay at your stand",
                        value: num(reserved),
                      },
                    ]
                  : []),
              ]}
              total={{
                label: "Merch sales",
                value: money(takings, e.currency),
              }}
            />
          </div>
        </>
      ) : (
        <Empty
          title="Open a shop"
          actions={edits && !isOver(e) && <Btn onClick={add}>Add an item</Btn>}
        >
          Sell shirts, towels and cups before the day, so you know how many to
          print and in which sizes.
        </Empty>
      )}
      {(item || (adding && edits)) && (
        <ItemSheet
          key={item?.id ?? "new"}
          item={item}
          onClose={() => {
            setOpen(null);
            if (adding) close();
          }}
        />
      )}
    </Page>
  );
}
