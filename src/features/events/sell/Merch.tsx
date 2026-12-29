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
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/kit/toast";
import { downloadCsv } from "@/lib/csv";
import { showMistake } from "@/lib/showMistake";
import { money, newId, num, useShow, useTitle } from "../lib";
import { ACCENTS } from "../media";
import { MerchArt } from "../parts/MerchArt";
import { MoneyField } from "../parts/MoneyField";
import { Off } from "../parts/Off";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import { isOver } from "../stats";
import { edit } from "../store";
import type { MerchArt as Art, MerchItem } from "../types";

const ARTS: { id: Art; name: string }[] = [
  { id: "tee", name: "T-shirt" },
  { id: "cap", name: "Cap" },
  { id: "tote", name: "Tote" },
  { id: "towel", name: "Towel" },
  { id: "flask", name: "Flask" },
];
const SIZES = ["S", "M", "L", "XL", "2XL"];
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
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const bad = {
    name: !m.name.trim() ? "Name it" : undefined,
    price: !m.price ? "Enter a price" : undefined,
    stock: m.stock < m.sold ? `${m.sold} already sold` : undefined,
  };
  const save = () => {
    setTried(true);
    showMistake();
    if (Object.values(bad).some(Boolean)) return;
    edit(e.id, (x) => ({
      merch: item
        ? x.merch.map((o) => (o.id === m.id ? m : o))
        : [...x.merch, m],
    }));
    toast(item ? "Item saved" : `${m.name} added to your shop`);
    onClose();
  };
  const colour = m.colours[Math.min(look, m.colours.length - 1)];
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={item ? item.name : "New item"}
      actions={
        <>
          <Btn onClick={save}>{item ? "Save item" : "Add to shop"}</Btn>
          {item && !item.sold && (
            <Btn kind="ghost" onClick={() => setAsking(true)}>
              Delete
            </Btn>
          )}
        </>
      }
    >
      <div className="k-form ev-form gap-5!">
        <div className="ev-artbox">
          <MerchArt
            art={m.art}
            photo={m.photo}
            colour={colour.hex}
            name={e.page.saved.title || e.name}
            label={`${m.name || "New item"} in ${colour.name}`}
          />
          {/* TODO(backend): upload the photo. */}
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
          error={tried ? bad.name : undefined}
        />
        <Field
          label="One line about it"
          value={m.note}
          onChange={(x) => setM({ ...m, note: x.target.value })}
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
                onChange={(x) =>
                  setM({
                    ...m,
                    colours: m.colours.map((c, i) =>
                      i === look
                        ? { name: "Own colour", hex: x.target.value }
                        : c,
                    ),
                  })
                }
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
                  sizes: SIZES.filter((o) =>
                    o === z ? !m.sizes.includes(z) : m.sizes.includes(o),
                  ),
                })
              }
              items={SIZES.map((z) => ({ id: z, name: z }))}
            />
            {m.bySize && m.sold > 0 && (
              <p className="k-soft leading-relaxed">
                Sold so far:{" "}
                {SIZES.filter((z) => m.bySize?.[z])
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
            hint={m.sold ? `${m.sold} sold so far` : undefined}
          />
        </div>
        <Toggle
          title="Show it in the shop"
          on={m.on}
          onChange={(on) => setM({ ...m, on })}
        />
      </div>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={`Delete ${item?.name}?`}
        action="Delete item"
        danger
        onConfirm={() => {
          edit(e.id, (x) => ({ merch: x.merch.filter((o) => o.id !== m.id) }));
          toast("Item deleted");
          onClose();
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
  const sales = e.merch.flatMap((m) =>
    (m.sales ?? []).map((s) => ({ ...s, item: m.id, what: m.name })),
  );
  type Sale = (typeof sales)[number];
  const got = sales.filter((s) => s.collected).length;
  const rows = sales
    .filter(
      (s) =>
        (item === "all" || s.item === item) &&
        `${s.name} ${s.email}`.toLowerCase().includes(q.toLowerCase().trim()),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const hand = (s: Sale, collected: boolean) => {
    edit(e.id, (x) => ({
      merch: x.merch.map((m) =>
        m.id === s.item
          ? {
              ...m,
              sales: m.sales?.map((o) =>
                o.id === s.id ? { ...o, collected } : o,
              ),
            }
          : m,
      ),
    }));
    toast(
      collected
        ? `${s.name} has their ${s.what}`
        : `${s.name}’s ${s.what} is back with you`,
    );
  };
  const save = () => {
    downloadCsv(`${e.id}-merch.csv`, [
      ["Name", "Email", "Item", "Size", "Collected"],
      ...sales.map((s) => [
        s.name,
        s.email,
        s.what,
        s.size ?? "",
        s.collected ? "Yes" : "No",
      ]),
    ]);
    toast("Merch list exported");
  };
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
          {num(got)} of {num(sales.length)} collected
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
              { head: "Item", cell: (s) => s.what },
              { head: "Size", cell: (s) => s.size ?? "One size" },
              {
                head: "Collected",
                cell: (s) => (
                  <Switch
                    aria-label={`${s.name} has collected their ${s.what}`}
                    checked={s.collected}
                    onCheckedChange={(on) => hand(s, on)}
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
    </>
  );
}

export function Merch() {
  const e = useEv();
  useTitle(`Merch, ${e.name}`);
  const empty = useShow() === "empty";
  const { tab, pick, adding, add, close } = useTab(["shop", "buyers"] as const);
  const [open, setOpen] = useState<string | null>(null);
  const items = empty ? [] : e.merch;
  const item = items.find((m) => m.id === open) ?? null;
  const takings = items.reduce((n, m) => n + m.sold * m.price, 0);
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
        !isOver(e) && <Btn onClick={add}>New item</Btn>
      }
    >
      <Off e={e} />
      {items.length > 0 && (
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
                      colour={m.colours[0].hex}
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
                      {num(m.sold)} of {num(m.stock)} sold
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
                  value: num(items.reduce((n, m) => n + m.sold, 0)),
                },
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
          actions={!isOver(e) && <Btn onClick={add}>Add an item</Btn>}
        >
          Sell shirts, towels and cups before the day, so you know how many to
          print and in which sizes.
        </Empty>
      )}
      {(item || adding) && (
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
