import type { CSSProperties } from "react";
import { LIVE } from "@/config/env";
import { PAGES } from "../blank";
import { clock, when, whereabouts } from "../lib";
import type { Ev, PageDesign } from "../types";
import { Editable } from "./Editable";

/** The top of the event's page. Sized in container units, so it also draws the small layout choices. */
export function LiveCover({
  e,
  d,
  onEdit,
  small,
}: {
  e: Ev;
  d: PageDesign;
  onEdit?: (change: Partial<PageDesign>) => void;
  small?: boolean;
}) {
  const name = d.title || "Your event";
  // The site puts the page people want next beside it.
  const next =
    LIVE &&
    (["programme", "people", "map"] as const).find((p) => !d.off.includes(p));
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length), 4);
  return (
    <div
      className="ev-live-cover"
      data-layout={d.layout}
      data-small={small ? "" : undefined}
    >
      <div
        className="in"
        style={
          {
            "--long": longest,
            "--all": Math.max(name.length, 6),
          } as CSSProperties
        }
      >
        <div className="bg">
          <img
            key={d.cover}
            src={d.cover}
            alt=""
            style={{ objectPosition: d.focus }}
          />
        </div>
        <div className="tx">
          <Editable
            className="title"
            block
            label="Event name on the page"
            hint="Your event"
            value={d.title}
            onChange={
              LIVE ? undefined : onEdit && ((title) => onEdit({ title }))
            }
          />
          {!small && (
            <>
              <div className="meta">
                <b>{when(e)}</b>
                <span>
                  {e.start && e.status !== "postponed" && (
                    <>
                      {LIVE ? "Doors" : "From"} {clock(e.start.slice(11))}
                      <br />
                    </>
                  )}
                  {whereabouts(e)}
                </span>
              </div>
              <div className="acts">
                <span className="btn fill">
                  <Editable
                    label="Button"
                    hint="Get tickets"
                    value={d.button}
                    onChange={
                      LIVE
                        ? undefined
                        : onEdit && ((button) => onEdit({ button }))
                    }
                  />
                </span>
                {next && (
                  <span className="btn line">
                    {d.names[next] ?? PAGES[next].name}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
