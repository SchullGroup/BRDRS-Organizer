import { useRef, type CSSProperties } from "react";
import { Check, Eye, EyeOff, Pipette, Plus, X } from "lucide-react";
import { Btn, Field, Pills, TextArea } from "@/kit/kit";
import { LIVE } from "@/config/env";
import { ON_FRONT, PAGES } from "../blank";
import { ACCENTS } from "../media";
import { PhotoPick } from "../parts/bits";
import { SortList } from "../parts/SortList";
import { mix, skin, textOn } from "../skin";
import type { Ev, PageDesign, PageId } from "../types";
import { LiveCover } from "./LiveCover";

interface PanelProps {
  e: Ev;
  d: PageDesign;
  change: (part: Partial<PageDesign>) => void;
}

const LAYOUTS: { id: PageDesign["layout"]; name: string }[] = [
  { id: "full", name: "Photo fills it" },
  { id: "split", name: "Words beside it" },
  { id: "poster", name: "Poster" },
];

/** Tap the photo on the part that must never be cropped out. */
function Focus({ d, change }: Pick<PanelProps, "d" | "change">) {
  const [x, y] = d.focus.split(" ").map(parseFloat);
  const box = useRef<HTMLButtonElement>(null);
  const put = (nx: number, ny: number) =>
    change({
      focus: `${Math.round(Math.max(0, Math.min(100, nx)))}% ${Math.round(Math.max(0, Math.min(100, ny)))}%`,
    });
  return (
    <button
      ref={box}
      type="button"
      className="ev-focus"
      aria-label={`Keep this part in view: ${Math.round(x)}% across, ${Math.round(y)}% down. Press the arrow keys to move it.`}
      onClick={(e) => {
        if (!e.detail || !box.current) return;
        const r = box.current.getBoundingClientRect();
        put(
          ((e.clientX - r.left) / r.width) * 100,
          ((e.clientY - r.top) / r.height) * 100,
        );
      }}
      onKeyDown={(e) => {
        const by = {
          ArrowLeft: [-5, 0],
          ArrowRight: [5, 0],
          ArrowUp: [0, -5],
          ArrowDown: [0, 5],
        }[e.key];
        if (!by) return;
        e.preventDefault();
        put(x + by[0], y + by[1]);
      }}
    >
      <img src={d.cover} alt="" />
      <i style={{ left: `${x}%`, top: `${y}%` }} />
    </button>
  );
}

export function LookPanel({ e, d, change }: PanelProps) {
  const own = !ACCENTS.some((a) => a.hex === d.accent);
  return (
    <>
      <section>
        <h2>Accent colour</h2>
        <div
          className="ev-swatches"
          role="radiogroup"
          aria-label="Accent colour"
        >
          {ACCENTS.map((a) => (
            <button
              key={a.hex}
              type="button"
              role="radio"
              aria-checked={d.accent === a.hex}
              aria-label={a.name}
              title={a.name}
              style={{ background: a.hex, color: textOn(a.hex) }}
              onClick={() => change(mix(a.hex, d.look))}
            >
              <Check aria-hidden />
            </button>
          ))}
          <label
            data-on={own ? "" : undefined}
            style={
              own
                ? { background: d.accent, color: textOn(d.accent) }
                : undefined
            }
            title="Your own colour"
          >
            <Pipette aria-hidden />
            <input
              type="color"
              aria-label="Your own colour"
              value={d.accent}
              onChange={(x) => change(mix(x.target.value, d.look))}
            />
          </label>
        </div>
        <p className="tip">
          Text on it turns black or white by itself, so it always reads.
        </p>
      </section>
      <section>
        <h2>Background</h2>
        <div className="ev-looks two" role="radiogroup" aria-label="Background">
          {(["dark", "light"] as const).map((look) => {
            const s = { ...d, ...mix(d.accent, look) };
            return (
              <button
                key={look}
                type="button"
                role="radio"
                aria-checked={d.look === look}
                onClick={() => d.look !== look && change(mix(d.accent, look))}
              >
                <span
                  className="ev-look mini"
                  data-look={look}
                  style={skin(s) as CSSProperties}
                  aria-hidden
                >
                  <b aria-hidden>Aa</b>
                  <i />
                </span>
                {look === "dark" ? "Dark" : "Light"}
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <h2>Cover photo</h2>
        <Focus d={d} change={change} />
        <p className="tip">
          Tap the part that should always stay in view, on any screen.
        </p>
        <PhotoPick
          value={d.cover}
          onPick={(cover) => change({ cover, focus: "50% 40%" })}
        />
      </section>
      <section>
        <h2>Top of the page</h2>
        <div
          className="ev-looks"
          role="radiogroup"
          aria-label="Layout of the top of the page"
        >
          {LAYOUTS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={d.layout === l.id}
              onClick={() => change({ layout: l.id })}
            >
              <span
                className="ev-look"
                data-look={d.look}
                style={skin(d)}
                aria-hidden
              >
                <LiveCover e={e} d={{ ...d, layout: l.id }} small />
              </span>
              {l.name}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2>Corners</h2>
        <Pills
          label="Corners"
          value={d.corner}
          onPick={(corner) => change({ corner })}
          items={[
            { id: "soft", name: "Soft" },
            { id: "crisp", name: "Crisp" },
          ]}
        />
      </section>
    </>
  );
}

export function WordsPanel({ d, change }: PanelProps) {
  const note = (i: number, part: Partial<PageDesign["notes"][number]>) =>
    change({
      notes: d.notes.map((n, at) => (at === i ? { ...n, ...part } : n)),
    });
  return (
    <>
      <p className="tip">
        You can also click any words in the preview and type there.
      </p>
      <section>
        {!LIVE && (
          <Field
            label="Name on the page"
            value={d.title}
            maxLength={48}
            onChange={(x) => change({ title: x.target.value })}
          />
        )}
        <TextArea
          label="One line about it"
          value={d.line}
          maxLength={140}
          onChange={(x) => change({ line: x.target.value })}
        />
        <TextArea
          label="About"
          rows={6}
          value={d.about}
          onChange={(x) => change({ about: x.target.value })}
          hint="What the day feels like, who it’s for, what to bring"
        />
        {!LIVE && (
          <Field
            label="Button"
            value={d.button}
            maxLength={24}
            onChange={(x) => change({ button: x.target.value })}
            hint="It always opens tickets"
          />
        )}
      </section>
      <section>
        <h2>Good to know</h2>
        {d.notes.map((n, i) => (
          <div key={i} className="ev-note">
            <Field
              label="Question"
              value={n.title}
              onChange={(x) => note(i, { title: x.target.value })}
            />
            <TextArea
              label="Answer"
              value={n.text}
              onChange={(x) => note(i, { text: x.target.value })}
            />
            <button
              type="button"
              className="k-x"
              aria-label={`Remove question ${i + 1}`}
              onClick={() =>
                change({ notes: d.notes.filter((_, at) => at !== i) })
              }
            >
              <X aria-hidden />
            </button>
          </div>
        ))}
        <Btn
          kind="soft"
          onClick={() =>
            change({ notes: [...d.notes, { title: "", text: "" }] })
          }
        >
          <Plus aria-hidden />
          Add a question
        </Btn>
      </section>
    </>
  );
}

export function PagesPanel({
  e,
  d,
  change,
  active,
  onActive,
}: PanelProps & { active: string | null; onActive: (p: PageId) => void }) {
  const list = d.order.filter((p) => p !== "band" || (!LIVE && e.mas));
  return (
    <>
      <p className="tip">
        Drag to change the order. The menu and the front page both follow it.
      </p>
      <section>
        <SortList
          label="Pages, in order"
          items={list}
          keyOf={(p) => p}
          nameOf={(p) => d.names[p] ?? PAGES[p].name}
          onOrder={(order) =>
            change({
              order: [...order, ...d.order.filter((p) => !order.includes(p))],
            })
          }
        >
          {(p) => {
            const on = !d.off.includes(p);
            const name = d.names[p] ?? PAGES[p].name;
            return (
              <div
                className="ev-pagerow"
                data-off={on ? undefined : ""}
                data-active={active === p ? "" : undefined}
              >
                <span>
                  <input
                    aria-label={`Name for ${PAGES[p].name}`}
                    value={name}
                    maxLength={20}
                    onFocus={() => onActive(p)}
                    onChange={(x) =>
                      change({ names: { ...d.names, [p]: x.target.value } })
                    }
                    onBlur={(x) =>
                      !x.target.value.trim() &&
                      change({ names: { ...d.names, [p]: undefined } })
                    }
                  />
                  <small>
                    {PAGES[p].what}
                    {!ON_FRONT.includes(p) && ". In the menu only"}
                  </small>
                </span>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={on ? `Hide ${name}` : `Show ${name}`}
                  disabled={p === "tickets"}
                  title={p === "tickets" ? "Tickets always shows" : undefined}
                  onClick={() => {
                    change({
                      off: on ? [...d.off, p] : d.off.filter((x) => x !== p),
                    });
                    onActive(p);
                  }}
                >
                  {on ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                </button>
              </div>
            );
          }}
        </SortList>
      </section>
    </>
  );
}
