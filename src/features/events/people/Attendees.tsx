import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Btn,
  Empty,
  Notice,
  Page,
  Pills,
  SearchBox,
  Select,
  Status,
  Table,
} from "@/kit/kit";
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { downloadCsv } from "@/lib/csv";
import { eventPath } from "@/config/navigation";
import { clock, many, num, shortDay, useTitle } from "../lib";
import { may } from "../live/may";
import { tap } from "../live/saving";
import { useEv } from "../parts/useEv";
import { guestName, isOver, tierName } from "../stats";
import type { Guest } from "../types";
import { askForNames } from "./actions";
import { GuestSheet } from "./GuestSheet";
import { ImportSheet } from "./ImportSheet";

const WHO = [
  { id: "all", name: "Everyone" },
  { id: "unnamed", name: "No name yet" },
  { id: "in", name: "Came in" },
  { id: "free", name: "Guest list" },
  { id: "refunded", name: "Refunded" },
] as const;
type Who = (typeof WHO)[number]["id"];
/** The organiser gave it to them. A free ticket somebody took themselves isn't on the guest list. */
const onList = (g: Guest) => g.gift ?? g.free;
const fits: Record<Who, (g: Guest) => boolean> = {
  all: (g) => g.state === "valid",
  unnamed: (g) => g.state === "valid" && !g.name,
  in: (g) => Object.keys(g.in).length > 0,
  free: (g) => g.state === "valid" && onList(g),
  refunded: (g) => g.state === "refunded",
};
const STEP = 25;

export function Attendees() {
  const e = useEv();
  useTitle(`Attendees, ${e.name}`);
  const [params, setParams] = useSearchParams();
  // Typed here and kept in the address a moment later: writing it there on every key would lose letters.
  const inUrl = params.get("q") ?? "";
  const [q, setQ] = useState(inUrl);
  const [seen, setSeen] = useState(inUrl);
  const [sent, setSent] = useState(inUrl);
  if (inUrl !== seen) {
    setSeen(inUrl);
    // The search in the top bar opens this page with new words.
    if (inUrl !== sent) setQ(inUrl);
  }
  const asked = params.get("show") as Who | "empty" | null;
  const who: Who = asked && asked in fits ? (asked as Who) : "all";
  const [tier, setTier] = useState("all");
  const [shown, setShown] = useState(STEP);
  const [open, setOpen] = useState<string | null>(params.get("ticket"));
  const importing = params.get("import") !== null;
  const [asking, setAsking] = useState(false);
  const ask = async () => {
    setAsking(true);
    await tap(async () => {
      const { asked } = await askForNames(e);
      toast(`We’ve asked ${many(asked, "buyer")}`);
    });
    setAsking(false);
  };
  const put = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setShown(STEP);
  };
  useEffect(() => {
    if (q === inUrl) return;
    const timer = setTimeout(() => {
      setSent(q);
      setParams(
        (now) => {
          const next = new URLSearchParams(now);
          if (q) next.set("q", q);
          else next.delete("q");
          return next;
        },
        { replace: true },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [q, inUrl, setParams]);
  const guests = asked === "empty" ? [] : e.guests;
  const words = q.toLowerCase().trim();
  const rows = guests.filter(
    (g) =>
      fits[who](g) &&
      (tier === "all" || g.tier === tier) &&
      (!words ||
        `${g.name ?? ""} ${g.email} ${g.code} ${g.order}`
          .toLowerCase()
          .includes(words)),
  );
  const guest = e.guests.find((g) => g.code === open);
  const last = (g: Guest) => Object.entries(g.in).at(-1);
  const save = () => {
    downloadCsv(`${e.id}-attendees.csv`, [
      [
        "Name",
        "Email",
        "Ticket type",
        "Guest list",
        "Code",
        "Order",
        "Checked in",
      ],
      ...rows.map((g) => [
        g.name ?? "",
        g.email,
        tierName(e, g.tier),
        onList(g) ? "Yes" : "",
        g.code,
        g.order,
        last(g)?.[0] ?? "",
      ]),
    ]);
    toast(`${many(rows.length, "person", "people")} exported`);
  };
  const mine = may(e, "tickets") && (!LIVE || !isOver(e));
  const sheet = importing && mine && (
    <ImportSheet onClose={() => put("import", null)} />
  );
  const unnamed = guests.filter(fits.unnamed);

  if (!guests.length)
    return (
      <Page title="Attendees">
        <Empty
          title="Nobody yet"
          actions={
            !mine ? undefined : e.tiers.length ? (
              <>
                <Btn onClick={() => put("import", "1")}>Import people</Btn>
                <Btn kind="soft" to={eventPath(e.id, "tickets?tab=free&new=1")}>
                  Give a free ticket
                </Btn>
              </>
            ) : (
              <Btn to={eventPath(e.id, "tickets?new=1")}>Create a ticket</Btn>
            )
          }
        >
          {!mine
            ? "People appear here as soon as they buy."
            : e.tiers.length
              ? "People appear here as soon as they buy. You can also bring in a guest list you already have."
              : "Create a ticket first. Then people can buy, or you can import a guest list."}
        </Empty>
        {sheet}
      </Page>
    );
  return (
    <Page
      title="Attendees"
      intro={
        who === "free"
          ? `${many(guests.filter(fits.free).length, "person", "people")} on the guest list. They have free tickets.`
          : `${many(guests.filter(fits.all).length, "person", "people")} with a ticket`
      }
      actions={
        <>
          <Btn kind="soft" onClick={save} disabled={!rows.length}>
            Export
          </Btn>
          {mine && <Btn onClick={() => put("import", "1")}>Import people</Btn>}
        </>
      }
    >
      {LIVE && !isOver(e) && who === "unnamed" && unnamed.length > 0 && (
        <Notice
          title={`${many(unnamed.length, "ticket")} without a name`}
          actions={
            <Btn small kind="white" busy={asking} onClick={ask}>
              Ask the buyers
            </Btn>
          }
        >
          We’ll email whoever bought each one and ask who’s coming.
        </Notice>
      )}
      <div className="grid gap-3.5">
        <div className="k-bar">
          <SearchBox
            label="Name, email, code or order"
            value={q}
            onChange={(v) => {
              setQ(v);
              setShown(STEP);
            }}
          />
          {e.tiers.length > 1 && (
            <div className="ev-inline">
              <Select
                label="Ticket type"
                value={tier}
                onChange={(x) => {
                  setTier(x.target.value);
                  setShown(STEP);
                }}
              >
                <option value="all">Any ticket type</option>
                {e.tiers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.people > 1
                      ? `${t.name} (one ticket for ${t.people})`
                      : t.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
        <Pills
          label="Show"
          value={who}
          onPick={(id) => put("show", id === "all" ? null : id)}
          items={WHO.filter((w) => w.id === "all" || guests.some(fits[w.id]))}
        />
      </div>
      <div className="k-card flush">
        <Table
          label="Attendees"
          rows={rows.slice(0, shown)}
          keyOf={(g) => g.code}
          onOpen={(g) => setOpen(g.code)}
          empty={
            <Empty title="No one matches">
              {words
                ? `Nothing for “${q}”. Try part of a name, an email or the code on the ticket.`
                : "Try a different ticket type or filter."}
            </Empty>
          }
          columns={[
            {
              head: "Name",
              cell: (g) => (
                <>
                  <b className={g.name ? undefined : "k-soft"}>
                    {guestName(g)}
                  </b>
                  <small>{g.email}</small>
                </>
              ),
            },
            {
              head: "Ticket type",
              cell: (g) => (
                <span>
                  {tierName(e, g.tier)}
                  {onList(g) && <small>Guest list</small>}
                </span>
              ),
            },
            {
              head: "Code",
              cell: (g) => <span className="tabular-nums">{g.code}</span>,
            },
            { head: "Order", cell: (g) => g.order },
            {
              head: "At the door",
              cell: (g) => {
                const v = last(g);
                return g.state === "refunded" ? (
                  <Status tone="bad">Refunded</Status>
                ) : v ? (
                  <Status tone="good">{`${shortDay(v[0])}, ${clock(v[1].at)}`}</Status>
                ) : (
                  <span className="k-soft">Not yet</span>
                );
              },
            },
          ]}
        />
        {rows.length > shown && (
          <div className="k-more">
            <span>
              {num(shown)} of {num(rows.length)}
            </span>
            <Btn small kind="soft" onClick={() => setShown(shown + 50)}>
              Show more
            </Btn>
          </div>
        )}
      </div>
      {guest && (
        <GuestSheet
          key={guest.code}
          guest={guest}
          onClose={() => {
            setOpen(null);
            if (params.get("ticket")) put("ticket", null);
          }}
        />
      )}
      {sheet}
    </Page>
  );
}
