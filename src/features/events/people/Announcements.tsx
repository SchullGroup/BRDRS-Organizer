import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import {
  Btn,
  Confirm,
  Empty,
  Field,
  Page,
  Pills,
  Select,
  Status,
  Tabs,
  TextArea,
  type Tone,
} from "@/kit/kit";
import { toast } from "@/kit/toast";
import { showMistake } from "@/lib/showMistake";
import {
  clock,
  day,
  many,
  newId,
  NOW,
  num,
  pct,
  TODAY,
  useShow,
  useTitle,
} from "../lib";
import { Phone } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import { owes } from "../stats";
import { edit } from "../store";
import type { Channel, Ev, News } from "../types";

const WAYS: { id: Channel; name: string }[] = [
  { id: "push", name: "Push" },
  { id: "email", name: "Email" },
  { id: "sms", name: "Text" },
];
const STATE: Record<News["state"], { tone: Tone; name: string }> = {
  sent: { tone: "good", name: "Sent" },
  scheduled: { tone: "info", name: "Scheduled" },
  draft: { tone: "plain", name: "Draft" },
};
const LIMIT = 178;

const groups = (e: Ev) => [
  {
    id: "everyone",
    name: "Everyone with a ticket",
    count: e.guests.filter((g) => g.state === "valid").length,
  },
  ...e.tiers.map((t) => ({
    id: t.id,
    name: t.name,
    count: e.guests.filter((g) => g.state === "valid" && g.tier === t.id)
      .length,
  })),
  ...(e.mas
    ? [
        {
          id: "owing",
          name: "People who owe a costume balance",
          count: e.masquerade.filter((m) => owes(e, m) > 0).length,
        },
      ]
    : []),
];
const at = (iso: string) => `${day(iso)}, ${clock(iso.slice(11, 16))}`;

function Composer({
  news,
  onClose,
}: {
  news: News | null;
  onClose: () => void;
}) {
  const e = useEv();
  const [n, setN] = useState<News>(
    news ?? {
      id: newId(),
      title: "",
      body: "",
      to: "everyone",
      by: ["push"],
      at: null,
      state: "draft",
      reach: 0,
      opened: 0,
    },
  );
  const [later, setLater] = useState(!!news?.at);
  const [date, setDate] = useState(news?.at?.slice(0, 10) ?? "");
  const [time, setTime] = useState(news?.at?.slice(11, 16) ?? "09:00");
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const all = groups(e);
  const to = all.find((g) => g.id === n.to) ?? all[0];
  const when = `${date}T${time}`;
  const bad = {
    title: !n.title.trim() ? "Add a title" : undefined,
    body: !n.body.trim()
      ? "Write your message"
      : n.by.includes("sms") && n.body.length > LIMIT
        ? `Texts can be ${LIMIT} characters. Trim ${n.body.length - LIMIT}, or turn Text off`
        : undefined,
    by: !n.by.length ? "Choose at least one way to send it" : undefined,
    to: !to.count ? "Nobody is in this group yet" : undefined,
    date:
      later && (!date || when <= `${TODAY}T${NOW}`)
        ? "Choose a time that hasn’t passed"
        : undefined,
  };
  const keep = (change: Partial<News>) =>
    edit(e.id, (x) => ({
      news: news
        ? x.news.map((o) => (o.id === n.id ? { ...n, ...change } : o))
        : [{ ...n, ...change }, ...x.news],
    }));
  const go = () => {
    setTried(true);
    showMistake();
    if (!Object.values(bad).some(Boolean)) setAsking(true);
  };
  const send = () => {
    keep(
      later
        ? { state: "scheduled", at: when }
        : { state: "sent", at: `${TODAY}T${NOW}`, reach: to.count },
    );
    toast(
      later
        ? `Scheduled for ${at(when)}`
        : `Sent to ${many(to.count, "person", "people")}`,
    );
    onClose();
  };
  const err = (k: keyof typeof bad) => (tried ? bad[k] : undefined);
  return (
    <Page
      back={{ to: "?", label: "Announcements" }}
      title={news ? "Edit announcement" : "New announcement"}
    >
      <div className="ev-two">
        <div className="k-form gap-6!">
          <Field
            label="Title"
            value={n.title}
            maxLength={60}
            onChange={(x) => setN({ ...n, title: x.target.value })}
            error={err("title")}
            autoFocus
          />
          <TextArea
            label="Message"
            rows={5}
            value={n.body}
            onChange={(x) => setN({ ...n, body: x.target.value })}
            error={err("body")}
            hint={`${n.body.length} characters. Say what changed and what to do about it`}
          />
          <Select
            label="Send to"
            value={n.to}
            onChange={(x) => setN({ ...n, to: x.target.value })}
            error={err("to")}
            hint={`${many(to.count, "person", "people")}. Refunded tickets are left out.`}
          >
            {all.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
          <div className="grid gap-3">
            <span className="k-legend">Send it by</span>
            <Pills
              label="Send it by"
              value={n.by}
              onPick={(w) =>
                setN({
                  ...n,
                  by: n.by.includes(w)
                    ? n.by.filter((x) => x !== w)
                    : [...n.by, w],
                })
              }
              items={WAYS}
            />
            {err("by") ? (
              <span className="text-[14px] font-semibold text-(--bad)">
                {bad.by}
              </span>
            ) : (
              <span className="k-soft text-[14px]">
                It also shows under Updates on your event page.
              </span>
            )}
          </div>
          <div className="grid gap-3">
            <span className="k-legend">When</span>
            <Pills
              label="When"
              value={later ? "later" : "now"}
              onPick={(v) => setLater(v === "later")}
              items={[
                { id: "now", name: "Now" },
                { id: "later", name: "Later" },
              ]}
            />
          </div>
          {later && (
            <div className="k-two items-start">
              <Field
                label="Day"
                type="date"
                min={TODAY}
                value={date}
                onChange={(x) => setDate(x.target.value)}
                error={err("date")}
              />
              <Field
                label="Time"
                type="time"
                value={time}
                onChange={(x) => setTime(x.target.value)}
                hint={`${e.city || "Event"} time`}
              />
            </div>
          )}
          <div className="k-acts">
            <Btn onClick={go}>{later ? "Schedule" : "Send"}</Btn>
            <Btn
              kind="soft"
              onClick={() => {
                keep({ state: "draft", at: later && date ? when : null });
                toast("Draft saved");
                onClose();
              }}
            >
              Save draft
            </Btn>
          </div>
        </div>
        <div className="ev-stick">
          <Phone className="ev-lock">
            <img src={e.page.saved.cover} alt="" />
            <time>
              <b>{(later && time) || NOW}</b>
              {day(later && date ? date : TODAY)}
            </time>
            <article>
              <b>{n.title || "Your title"}</b>
              <p>
                {n.body ||
                  "Your message shows here, the way people see it on their phone."}
              </p>
              <small>{e.name}</small>
            </article>
          </Phone>
        </div>
      </div>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={
          later
            ? "Schedule this?"
            : `Send to ${many(to.count, "person", "people")}?`
        }
        action={later ? "Schedule" : "Send now"}
        onConfirm={send}
      >
        {later
          ? `It goes to ${many(to.count, "person", "people")} on ${at(when)}. You can change or stop it until then.`
          : "It goes out straight away and can’t be called back."}
      </Confirm>
    </Page>
  );
}

export function Announcements() {
  const e = useEv();
  useTitle(`Announcements, ${e.name}`);
  const empty = useShow() === "empty";
  const { tab, pick, adding, add, close } = useTab([
    "all",
    "scheduled",
    "draft",
  ] as const);
  const [params, setParams] = useSearchParams();
  const open = params.get("edit");
  const setOpen = (id: string) => setParams({ edit: id });
  const [stopping, setStopping] = useState<News | null>(null);
  const news = empty ? [] : e.news;
  const count = (s: News["state"]) => news.filter((n) => n.state === s).length;
  const rows = tab === "all" ? news : news.filter((n) => n.state === tab);
  const all = groups(e);
  if (open || adding)
    return (
      <Composer
        key={open ?? "new"}
        news={news.find((n) => n.id === open) ?? null}
        onClose={open ? () => setParams({}) : close}
      />
    );
  if (!news.length)
    return (
      <Page title="Announcements">
        <Empty
          title="Nothing sent yet"
          actions={
            e.status !== "cancelled" && <Btn onClick={add}>Write one</Btn>
          }
        >
          Gate changes, set times, a thank you after. It reaches people’s phones
          and your event page together.
        </Empty>
      </Page>
    );
  return (
    <Page
      title="Announcements"
      actions={
        e.status !== "cancelled" && <Btn onClick={add}>New announcement</Btn>
      }
    >
      <Tabs
        label="Announcements"
        value={tab}
        onPick={pick}
        items={[
          { id: "all", name: "All", count: news.length },
          { id: "scheduled", name: "Scheduled", count: count("scheduled") },
          { id: "draft", name: "Drafts", count: count("draft") },
        ]}
      />
      {rows.length ? (
        <ul className="ev-news">
          {rows.map((n) => (
            <li key={n.id}>
              <div>
                <Status tone={STATE[n.state].tone}>
                  {n.at
                    ? `${STATE[n.state].name}${n.state === "scheduled" ? " for" : ""} ${at(n.at)}`
                    : STATE[n.state].name}
                </Status>
                <h2>{n.title || "No title yet"}</h2>
                <p>{n.body}</p>
                <small>
                  To{" "}
                  {(all.find((g) => g.id === n.to)?.name ?? "everyone").replace(
                    /^\w/,
                    (c) =>
                      n.to === "everyone" || n.to === "owing"
                        ? c.toLowerCase()
                        : c,
                  )}{" "}
                  by{" "}
                  {n.by
                    .map((b) =>
                      WAYS.find((w) => w.id === b)?.name.toLowerCase(),
                    )
                    .join(" and ")}
                </small>
              </div>
              {n.state === "sent" ? (
                <dl>
                  <div>
                    <dt>Reached</dt>
                    <dd>{num(n.reach)}</dd>
                  </div>
                  {n.opened > 0 && (
                    <div>
                      <dt>Opened</dt>
                      <dd>{pct(n.opened, n.reach)}%</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <div className="acts">
                  <Btn small kind="soft" onClick={() => setOpen(n.id)}>
                    {n.state === "draft" ? "Finish it" : "Edit"}
                  </Btn>
                  <Btn small kind="ghost" onClick={() => setStopping(n)}>
                    {n.state === "draft" ? "Delete" : "Don’t send"}
                  </Btn>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="k-soft">
          {tab === "draft" ? "No drafts." : "Nothing scheduled."}
        </p>
      )}
      <Confirm
        open={!!stopping}
        onClose={() => setStopping(null)}
        title={
          stopping?.state === "draft"
            ? "Delete this draft?"
            : "Don’t send this?"
        }
        action={
          stopping?.state === "draft" ? "Delete draft" : "Keep it as a draft"
        }
        danger={stopping?.state === "draft"}
        onConfirm={() => {
          const n = stopping;
          if (!n) return;
          edit(e.id, (x) => ({
            news:
              n.state === "draft"
                ? x.news.filter((o) => o.id !== n.id)
                : x.news.map((o) =>
                    o.id === n.id
                      ? { ...o, state: "draft" as const, at: null }
                      : o,
                  ),
          }));
          toast(n.state === "draft" ? "Draft deleted" : "Moved to drafts");
          setStopping(null);
        }}
      >
        {stopping?.state === "draft"
          ? "Nobody has seen it."
          : "It won’t go out. You can send it another time."}
      </Confirm>
    </Page>
  );
}
