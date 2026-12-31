import type { CSSProperties, ReactNode } from "react";
import {
  BatteryFull,
  Bed,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Gift,
  Handshake,
  Share,
  Signal,
  Store,
} from "lucide-react";
import { LIVE } from "@/config/env";
import { PAGES } from "../blank";
import { clock, day, eventDays, many, money, when } from "../lib";
import { skin } from "../skin";
import { tierState } from "../stats";
import type { Ev, PageDesign, PageId } from "../types";
import { Editable } from "./Editable";
import "./app.css";

interface Props {
  e: Ev;
  d: PageDesign;
  onEdit?: (change: Partial<PageDesign>) => void;
  onPart?: (part: PageId | "cover" | "words" | "notes") => void;
  active?: string | null;
  /** How tall the phone is, so the cover takes the share of it that it does in the app. */
  height: number;
}

/** The event inside the BRDRS app, drawn from the unsaved design. Mirrors the app's event_home.dart, so what the app decides
    for itself, like the order of things, isn't up for changing here. */
export function AppPreview({ e, d, onEdit, onPart, active, height }: Props) {
  const has = (p: PageId) => !d.off.includes(p);
  const nameOf = (p: PageId) => d.names[p] ?? PAGES[p].name;
  const talks = /summit|conference/i.test(e.kind);
  const people = has("people")
    ? e.people.filter((p) => p.state === "confirmed")
    : [];
  const days = eventDays(e);
  const sessions = has("programme") ? e.sessions : [];
  const word = Math.max(
    ...(d.title || e.name).split(/\s+/).map((w) => w.length),
  );
  const open = e.tiers.filter((t) => tierState(e, t) === "onsale");
  const from = open.length ? Math.min(...open.map((t) => t.price)) : null;
  const part = (
    id: PageId | "cover" | "words" | "notes",
    children: ReactNode,
    className?: string,
  ) => (
    <section
      data-part={id}
      data-active={active === id ? "" : undefined}
      className={className}
      onClick={(x) => {
        if (!(x.target as HTMLElement).closest(".ev-edit")) onPart?.(id);
      }}
    >
      {children}
    </section>
  );
  const rows: { id: PageId; name: string; note: string; icon: ReactNode }[] = [
    ...(has("meet")
      ? [
          {
            id: "meet" as const,
            name: "See who else is going",
            note: "You choose what they see of you",
            icon: <Handshake />,
          },
        ]
      : []),
    ...(has("vendors") && e.stands.length
      ? [
          {
            id: "vendors" as const,
            name: nameOf("vendors"),
            note: many(e.stands.length, "stand"),
            icon: <Store />,
          },
        ]
      : []),
    ...(has("merch")
      ? [
          {
            id: "merch" as const,
            name: nameOf("merch"),
            note: "Keep something now, pay when you collect it",
            icon: <Gift />,
          },
        ]
      : []),
    ...(has("stay")
      ? [
          {
            id: "stay" as const,
            name: `Sleep near ${e.city || "the venue"}`,
            note: "Stays you can book now",
            icon: <Bed />,
          },
        ]
      : []),
  ];
  return (
    <div
      className="ev-app"
      data-pick={onPart ? "" : undefined}
      style={
        {
          ...skin(d),
          "--cover": `${Math.min(690, Math.max(440, height * 0.8))}px`,
          "--word": word,
        } as CSSProperties
      }
    >
      <div className="sys" aria-hidden>
        <span>9:41</span>
        <span>
          <Signal />
          <BatteryFull />
        </span>
      </div>
      <div className="ico" aria-hidden>
        <i>
          <ChevronLeft />
        </i>
        <i>
          <Share />
        </i>
      </div>
      {part(
        "cover",
        <>
          <div className="pic">
            <img
              key={d.cover}
              src={d.cover}
              alt=""
              style={{ objectPosition: d.focus }}
            />
          </div>
          <div className="words">
            <Editable
              className="name"
              block
              label="Event name in the app"
              hint="Your event"
              value={d.title}
              onChange={
                LIVE ? undefined : onEdit && ((title) => onEdit({ title }))
              }
            />
            <b>{when(e)}</b>
            <p>
              {[
                e.start && e.status !== "postponed"
                  ? `${clock(e.start.slice(11, 16))}${e.end ? ` to ${clock(e.end.slice(11, 16))}` : ""}`
                  : "",
                e.venue,
              ]
                .filter(Boolean)
                .join(". ")}
            </p>
            <small>By {e.host}</small>
          </div>
        </>,
        d.layout === "split" ? "cover split" : "cover",
      )}
      {part(
        "words",
        <>
          <Editable
            className="lead"
            block
            label="One line about the event"
            hint="Say it in one line"
            value={d.line}
            onChange={onEdit && ((line) => onEdit({ line }))}
          />
          <Editable
            block
            lines
            label="About the event"
            hint="Tell people what the day feels like, who it’s for and what to bring."
            value={d.about}
            onChange={onEdit && ((about) => onEdit({ about }))}
          />
        </>,
      )}
      {people.length > 0 &&
        part(
          "people",
          <>
            <header>
              <h2>{talks ? "Who’s speaking" : "Who’s playing"}</h2>
              <span className="more">All {people.length}</span>
            </header>
            <ul className="reel">
              {people.map((p) => (
                <li key={p.id} data-plain={p.img ? undefined : ""}>
                  {p.img ? (
                    <img src={p.img} alt="" />
                  ) : (
                    <i aria-hidden>
                      {p.name
                        .split(" ")
                        .slice(0, 2)
                        .map((w) => w[0])
                        .join("")}
                    </i>
                  )}
                  <b>{p.name}</b>
                  <span>{p.role}</span>
                </li>
              ))}
            </ul>
          </>,
        )}
      {sessions.length > 0 &&
        part(
          "programme",
          talks ? (
            <>
              <h2>
                {days.length === 1
                  ? "How it runs"
                  : `${["", "", "Two days", "Three days", "Four days"][days.length] ?? `${days.length} days`}, one building`}
              </h2>
              <ol className="days">
                {days.map((x) => (
                  <li key={x}>
                    <span>
                      <b>{Number(x.slice(8))}</b>
                      <small className="time">
                        {day(x).replace(/ \d+/, "")}
                      </small>
                    </span>
                    <ul>
                      {sessions
                        .filter((s) => s.day === x)
                        .slice(0, 3)
                        .map((s) => (
                          <li key={s.id}>
                            <b>{s.title}</b>
                            <small>{clock(s.start)}</small>
                          </li>
                        ))}
                    </ul>
                    <ChevronRight aria-hidden />
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <div className="run">
              <h2>{nameOf("programme")}</h2>
              <ol>
                {sessions.slice(0, 6).map((s) => (
                  <li key={s.id}>
                    <small>{clock(s.start)}</small>
                    <b>{s.title}</b>
                  </li>
                ))}
              </ol>
            </div>
          ),
        )}
      {has("map") &&
        e.venue &&
        part(
          "map",
          <div className="venue">
            <img src={e.cover} alt="" />
            <h2>{e.venue}</h2>
            <p>{e.address}</p>
            <span className="see">
              {talks ? "See inside" : "See the grounds"}
            </span>
          </div>,
        )}
      {rows.length > 0 && (
        <div className="rows">
          {rows.map((r) => (
            <div key={r.id} data-part={r.id}>
              {r.icon}
              <span>
                <b>{r.name}</b>
                <small>{r.note}</small>
              </span>
              <ChevronRight aria-hidden />
            </div>
          ))}
        </div>
      )}
      {d.notes.length > 0 &&
        part(
          "notes",
          <>
            <h2>Good to know</h2>
            <ul className="folds">
              {d.notes.map((n, i) => (
                <li key={i}>
                  <b>{n.title}</b>
                  <ChevronDown aria-hidden />
                </li>
              ))}
            </ul>
          </>,
        )}
      <p className="by">
        {d.title || e.name} is run by {e.host}. Tickets by BRDRS.
      </p>
      <footer>
        <div className="buy" data-part="tickets">
          {from !== null && (
            <span>
              <b>{from ? money(from, e.currency) : "Free"}</b>
              <small>From, for one ticket</small>
            </span>
          )}
          <span className="go">
            {from === null ? "See the tickets" : "Get tickets"}
          </span>
        </div>
      </footer>
    </div>
  );
}
