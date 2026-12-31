import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ChevronDown, MapPin, Menu } from "lucide-react";
import { LIVE } from "@/config/env";
import { ON_FRONT, PAGES } from "../blank";
import { clock, day, eventDays, money } from "../lib";
import { MerchArt } from "../parts/MerchArt";
import { skin } from "../skin";
import { tierState } from "../stats";
import type { Ev, PageDesign, PageId } from "../types";
import { Editable } from "./Editable";
import { LiveCover } from "./LiveCover";
import "./live.css";

interface Props {
  e: Ev;
  d: PageDesign;
  onEdit?: (change: Partial<PageDesign>) => void;
  /** Click a part of the page to open its controls. */
  onPart?: (part: PageId | "cover" | "words" | "notes") => void;
  active?: string | null;
  phone?: boolean;
}

/** Parts glide to their new place when the order changes. */
function useGlide(order: string) {
  const box = useRef<HTMLDivElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, number>();
    for (const el of box.current?.querySelectorAll<HTMLElement>(
      ":scope > [data-part]",
    ) ?? []) {
      const id = el.dataset.part ?? "";
      next.set(id, el.offsetTop);
      const was = tops.current.get(id);
      if (calm || !tops.current.size) continue;
      if (was === undefined)
        el.animate(
          [
            { opacity: 0, transform: "scale(.97)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 280, easing: "cubic-bezier(.23,1,.32,1)" },
        );
      else if (was !== el.offsetTop)
        el.animate(
          [
            { transform: `translateY(${was - el.offsetTop}px)` },
            { transform: "none" },
          ],
          { duration: 420, easing: "cubic-bezier(.23,1,.32,1)" },
        );
    }
    tops.current = next;
  }, [order]);
  return box;
}

function Soon({ text }: { text: string }) {
  return <p className="soon">{text}</p>;
}

function Part({ id, e, d }: { id: PageId; e: Ev; d: PageDesign }) {
  const name = d.names[id] ?? PAGES[id].name;
  const people = e.people.filter((p) => p.state === "confirmed");
  const days = eventDays(e);
  if (id === "people") {
    const talks = (
      LIVE
        ? /conference|summit|talk|expo|trade|business/i
        : /summit|conference/i
    ).test(e.kind);
    // The site shows photos when everybody has one.
    const plain = talks || (LIVE && people.some((p) => !p.img));
    return (
      <div className="wrap">
        <h2>{talks ? "Who’s speaking" : "Who’s playing"}</h2>
        {!people.length ? (
          <Soon text="Names you add to your line-up appear here once they confirm." />
        ) : plain ? (
          <ul className="names">
            {people.map((p) => (
              <li key={p.id}>
                {p.img && <img src={p.img} alt="" />}
                <b>{p.name}</b>
                <span>{p.role}</span>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="reel">
            {people.map((p) => (
              <li key={p.id} data-plain={p.img ? undefined : ""}>
                {p.img && <img src={p.img} alt="" />}
                <b>{p.name}</b>
                <span>{p.role}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  if (id === "programme")
    return (
      <div className="wrap">
        <h2>
          {LIVE && days.length === 1
            ? "How it runs"
            : LIVE || (name === "Programme" && days.length > 1)
              ? `${["", "One day", "Two days", "Three days", "Four days"][days.length] ?? `${days.length} days`}${LIVE ? "" : ", one building"}`
              : name}
        </h2>
        {!e.sessions.length ? (
          <Soon text="Sessions you add to the programme appear here." />
        ) : (
          <div className="days">
            {days.map((x) => (
              <div key={x}>
                <span className="ink">{day(x)}</span>
                <ol>
                  {e.sessions
                    .filter((s) => s.day === x)
                    .slice(0, days.length > 1 ? 4 : 6)
                    .map((s) => (
                      <li key={s.id}>
                        <small>{clock(s.start)}</small>
                        <b>{s.title}</b>
                      </li>
                    ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  if (id === "tickets")
    return (
      <div className="wrap tix">
        <div>
          <h2>Get in</h2>
          <p className="soft">
            Pay once, then send tickets to your friends by name. You can pass a
            ticket on until doors open.
          </p>
        </div>
        {!e.tiers.length ? (
          <Soon text="Tickets you create appear here." />
        ) : (
          <ul>
            {e.tiers.map((t) => {
              const s = tierState(e, t),
                gone = s === "soldout" || s === "ended";
              return (
                <li key={t.id} data-gone={gone ? "" : undefined}>
                  <span>
                    <b>{t.name}</b>
                    <small>{t.about}</small>
                  </span>
                  <b>
                    {gone
                      ? "Gone"
                      : t.price
                        ? money(t.price, e.currency)
                        : "Free"}
                  </b>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  if (id === "map")
    return (
      <div className="wrap venue" data-photo={LIVE ? "" : undefined}>
        {LIVE ? <img src={d.cover} alt="" /> : <MapPin aria-hidden />}
        <h2>{e.venue || "Venue to come"}</h2>
        <p>{e.address || "Add the address in Event details"}</p>
        <span className="btn plain">
          {name === "Map" ? "See the map" : "Walk the grounds"}
        </span>
      </div>
    );
  if (id === "band")
    return (
      <div className="wrap">
        <h2>Then take the road</h2>
        {!e.sections.length ? (
          <Soon text="Costume sections you add appear here." />
        ) : (
          <ul className="mas">
            {e.sections.map((s) => (
              <li key={s.id}>
                <img src={s.img} alt="" />
                <b>{s.name}</b>
                <span>{s.about}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  if (id === "merch")
    return (
      <div className="wrap">
        <h2>
          {name === "Shop" ? "Something to take home" : "Wear it on the road"}
        </h2>
        {!e.merch.some((m) => m.on) ? (
          <Soon text="Things you put in your shop appear here." />
        ) : (
          <ul className="shelf">
            {e.merch
              .filter((m) => m.on)
              .slice(0, 4)
              .map((m, i) => (
                <li key={m.id}>
                  <MerchArt
                    art={m.art}
                    photo={m.photo}
                    colour={m.colours[i % m.colours.length].hex}
                    name={d.title || e.name}
                  />
                  <b>{m.name}</b>
                  <span>{money(m.price, e.currency)}</span>
                </li>
              ))}
          </ul>
        )}
      </div>
    );
  return (
    <div className="wrap">
      <h2>Sleep near {(LIVE && e.area) || e.venue || "the venue"}</h2>
      <Soon text="BRDRS adds places to stay near your venue. There’s nothing for you to set up." />
    </div>
  );
}

/** The event's front page as buyers will see it, drawn from the unsaved design. */
export function LivePage({ e, d, onEdit, onPart, active, phone }: Props) {
  // TODO(website): show the band part when connected, once the event page can open a real band's costumes.
  const on = d.order.filter(
    (p) => !d.off.includes(p) && (p !== "band" || (!LIVE && e.mas)),
  );
  // Tickets already has its own button beside the menu.
  const menu = on.filter((p) => p !== "tickets");
  const front = on.filter((p) => ON_FRONT.includes(p));
  const box = useGlide(front.join());
  const nameOf = (p: PageId) => d.names[p] ?? PAGES[p].name;
  const part = (
    id: PageId | "cover" | "words" | "notes",
    children: ReactNode,
    className = "",
  ) => (
    <section
      key={id}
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
  const notes = d.notes;
  // The site answers this one itself, from Event details.
  const age = LIVE &&
    e.age !== "all" && {
      title: "Is there an age limit?",
      text: e.ageNote || `You need to be ${e.age} or over. Bring photo ID.`,
    };
  const setNote = (i: number, change: Partial<(typeof notes)[number]>) =>
    onEdit?.({
      notes: notes.map((n, at) => (at === i ? { ...n, ...change } : n)),
    });
  return (
    <div
      className="ev-live"
      data-look={d.look}
      data-phone={phone ? "" : undefined}
      data-pick={onPart ? "" : undefined}
      style={skin(d)}
    >
      <header className="top" data-over={d.layout === "full" ? "" : undefined}>
        <b>{d.title || "Your event"}</b>
        {phone ? (
          <Menu aria-hidden />
        ) : (
          <nav aria-label="Pages in this event">
            {menu.slice(0, LIVE ? 4 : 5).map((p) => (
              <span key={p}>{nameOf(p)}</span>
            ))}
            {(LIVE || menu.length > 5) && <span>More</span>}
          </nav>
        )}
        {!phone && (
          <span className="btn fill sm">
            {LIVE ? "Get tickets" : "Tickets"}
          </span>
        )}
      </header>
      <div ref={box}>
        {part("cover", <LiveCover e={e} d={d} onEdit={onEdit} />)}
        {part(
          "words",
          <div className="wrap about">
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
          </div>,
        )}
        {front.map((p) => part(p, <Part id={p} e={e} d={d} />))}
        {(age || notes.length > 0) &&
          part(
            "notes",
            <div className="wrap notes">
              <h2>Good to know</h2>
              <ul>
                {age && (
                  <li>
                    <Editable className="q" block label="" value={age.title} />
                    <ChevronDown aria-hidden />
                    <Editable block lines label="" value={age.text} />
                  </li>
                )}
                {notes.map((n, i) => (
                  <li key={i}>
                    <Editable
                      className="q"
                      block
                      label={`Question ${i + 1}`}
                      hint="Question"
                      value={n.title}
                      onChange={onEdit && ((title) => setNote(i, { title }))}
                    />
                    <ChevronDown aria-hidden />
                    <Editable
                      block
                      lines
                      label={`Answer ${i + 1}`}
                      hint="Answer"
                      value={n.text}
                      onChange={onEdit && ((text) => setNote(i, { text }))}
                    />
                  </li>
                ))}
              </ul>
            </div>,
          )}
        <footer className="wrap">
          <nav aria-label="Everything in this event">
            {on.map((p) => (
              <span key={p}>{nameOf(p)}</span>
            ))}
          </nav>
          <p>Hosted by {e.host}, on BRDRS</p>
        </footer>
      </div>
    </div>
  );
}
