import type { CSSProperties } from "react";
import { LIVE } from "@/config/env";
import { clock, day as dayName, eventDays, when } from "../lib";
import { QR } from "../parts/bits";
import { textOn } from "../skin";
import type { BadgeDesign, Ev } from "../types";
import { SIZES, type Wearer } from "./badge";
import "./badges.css";

/** One badge, drawn in units of its own width so the preview and the print match. */
export function BadgeCard({
  e,
  b,
  who,
  side = "front",
}: {
  e: Ev;
  b: BadgeDesign;
  who: Wearer;
  side?: "front" | "back";
}) {
  const d = e.page.saved;
  const [w, h] = SIZES[b.size].mm;
  const days = eventDays(e);
  const style = {
    aspectRatio: `${w}/${h}`,
    "--fill": b.accent ? d.accent : "#fff",
    "--on": b.accent ? textOn(d.accent) : "#000",
  } as CSSProperties;
  if (side === "back")
    return (
      <div className="bg" data-size={b.size} data-side="back" style={style}>
        <div className="in">
          {b.back === "programme" && (
            <>
              <b className="ttl">{days.length > 1 ? "What’s on" : when(e)}</b>
              <div className="days">
                {days.map((x) => (
                  <div key={x}>
                    {days.length > 1 && <b>{dayName(x)}</b>}
                    <ul>
                      {e.sessions
                        .filter((s) => s.day === x)
                        .sort((p, q) => p.start.localeCompare(q.start))
                        .slice(0, days.length > 1 ? 7 : 12)
                        .map((s) => (
                          <li key={s.id}>
                            <time>{clock(s.start)}</time>
                            <span>{s.title}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          )}
          {b.back === "map" && (
            <>
              <b className="ttl">Find your way</b>
              <svg viewBox="0 0 100 120" className="plan" aria-hidden>
                <path d={e.plan.ground} />
                {e.places.map((p) =>
                  p.w ? (
                    <g key={p.id}>
                      <rect
                        x={p.x - p.w / 2}
                        y={p.y - p.h / 2}
                        width={p.w}
                        height={p.h}
                        rx="1.6"
                      />
                      {p.w > 14 && (
                        <text x={p.x} y={p.y + 1.2}>
                          {p.name}
                        </text>
                      )}
                    </g>
                  ) : (
                    <g key={p.id}>
                      <circle cx={p.x} cy={p.y} r="1.8" />
                      <text x={p.x} y={p.y + 6}>
                        {p.name}
                      </text>
                    </g>
                  ),
                )}
              </svg>
            </>
          )}
          {b.back === "blank" && <b className="mid">{d.title || e.name}</b>}
        </div>
      </div>
    );
  return (
    <div
      className="bg"
      data-size={b.size}
      data-plain={b.accent ? undefined : ""}
      style={style}
    >
      <div className="band">
        {b.size === "a6" && <i className="hole" />}
        <b>{d.title || e.name}</b>
        <span>{when(e)}</span>
      </div>
      <div className="in">
        {b.photo && who.img && b.size !== "wrist" && (
          <img src={who.img} alt="" />
        )}
        <div className="who">
          {who.name ? (
            <strong data-long={who.name.length > 16 ? "" : undefined}>
              {who.name}
            </strong>
          ) : (
            <strong className="line" aria-label="Space to write a name" />
          )}
          {b.company && who.role && <p>{who.role}</p>}
        </div>
        <div className="foot">
          <div>
            <b>{who.kind}</b>
            {b.days && days.length > 1 && (
              <span>
                {who.days.length === days.length
                  ? "All days"
                  : who.days.map((x) => dayName(x)).join(", ")}
              </span>
            )}
          </div>
          {b.code && (who.code || !LIVE) && (
            <QR seed={who.code ?? who.id} label="" />
          )}
        </div>
      </div>
    </div>
  );
}
