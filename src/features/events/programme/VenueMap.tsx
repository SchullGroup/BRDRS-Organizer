import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  Check,
  DoorOpen,
  HeartPulse,
  Mic2,
  Store,
  Toilet,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { Btn, Field, Page, Pills, TextArea } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import { LIVE } from "@/config/env";
import { liveUrl, useShow, useTitle } from "../lib";
import { may } from "../live/may";
import { tap } from "../live/saving";
import { useEv } from "../parts/useEv";
import type { Ev, MapPlace, PlaceKind } from "../types";
import {
  addPlace,
  changePlace,
  deletePlace,
  drawPlan,
  restorePlace,
} from "./actions";
import { MapGround } from "./MapGround";
import { OwnPlanEditor, OwnPlanFrame, OwnPlanRow } from "./OwnPlan";
import { SAMPLE_PLAN } from "./sitePlan";
import { TALL, useSwing, viewAt } from "./tilt";
import "./map.css";

const KINDS: {
  id: PlaceKind;
  name: string;
  glyph: typeof Mic2;
  w: number;
  h: number;
  how: string;
}[] = [
  { id: "stage", name: "Stage or room", glyph: Mic2, w: 34, h: 16, how: "" },
  {
    id: "food",
    name: "Food and drink",
    glyph: Utensils,
    w: 26,
    h: 12,
    how: "",
  },
  { id: "stand", name: "Stands", glyph: Store, w: 26, h: 12, how: "" },
  {
    id: "help",
    name: "First aid and help",
    glyph: HeartPulse,
    w: 0,
    h: 0,
    how: "",
  },
  { id: "toilet", name: "Toilets", glyph: Toilet, w: 0, h: 0, how: "" },
  { id: "way", name: "Way in or out", glyph: DoorOpen, w: 0, h: 0, how: "" },
];
const kindOf = (k: PlaceKind) => KINDS.find((x) => x.id === k) ?? KINDS[0];
/** Too small for a name: the plan shows its stand number instead. */
const tiny = (p: MapPlace) => p.w > 0 && p.w < 13;
const clamp = (n: number, a: number, b: number) =>
  Math.round(Math.max(a, Math.min(b, n)));

/** What it's called and how to find it. Kept here while they type, so saving as they go can't take a space from them. */
function PlaceWords({
  place,
  onChange,
}: {
  place: MapPlace;
  onChange: (change: Partial<MapPlace>) => void;
}) {
  const [name, setName] = useState(place.name);
  const [how, setHow] = useState(place.how);
  return (
    <>
      <Field
        label="Name"
        value={name}
        maxLength={60}
        onChange={(x) => {
          setName(x.target.value);
          if (!LIVE || x.target.value.trim())
            onChange({ name: x.target.value });
        }}
        error={LIVE && !name.trim() ? "Give it a name" : undefined}
      />
      <TextArea
        label="How to find it"
        value={how}
        maxLength={300}
        onChange={(x) => {
          setHow(x.target.value);
          onChange({ how: x.target.value });
        }}
        placeholder="Behind the main stage, up the ramp."
        hint="People read this when they tap it"
      />
    </>
  );
}

export function VenueMap() {
  const e = useEv();
  useTitle(`Venue map, ${e.name}`);
  const show = useShow();
  const edits = may(e, "page");
  // ?show=empty hides what the sample came with, so you can still try adding to a bare map.
  const [hidden] = useState(
    () => new Set(show === "empty" ? e.places.map((p) => p.id) : []),
  );
  const places = e.places.filter((p) => !hidden.has(p.id));
  const first = e.plan.first ?? "2d";
  const [seen, setSeen] = useState<"2d" | "3d">(show === "3d" ? "3d" : first);
  const view = viewAt(useSwing(seen === "3d" ? 1 : 0));
  const own = e.plan.own;
  const [placing, setPlacing] = useState(show === "plan");
  const draw = (change: Partial<Ev["plan"]>) => drawPlan(e, change);
  const wanted = !LIVE && show === "plan" && !own;
  // ?show=plan puts a made-up site plan on the sample, to look at the tools with one there.
  useEffect(() => {
    if (wanted) void draw({ own: { ...SAMPLE_PLAN } });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on the way in: removing it afterwards has to work
  }, []);
  const [on, setOn] = useState<string | null>(
    show === "place" ? (places[0]?.id ?? null) : null,
  );
  const plan = useRef<HTMLDivElement>(null);
  const thumb = useRef(false);
  const grab = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const place = places.find((p) => p.id === on);
  const put = (id: string, change: Partial<MapPlace>) => {
    const was = e.places.find((p) => p.id === id);
    if (was) void changePlace(e, was, change);
  };
  const at = (x: PointerEvent) => {
    const r = plan.current?.getBoundingClientRect();
    if (!r) return { x: 50, y: 60 };
    const [px, py] = view.from(
      ((x.clientX - r.left) / r.width) * 100,
      ((x.clientY - r.top) / r.height) * 120,
    );
    return { x: px, y: py };
  };
  const down = (x: PointerEvent<HTMLElement>, p: MapPlace) => {
    x.currentTarget.setPointerCapture(x.pointerId);
    const from = at(x);
    if (edits) grab.current = { id: p.id, dx: p.x - from.x, dy: p.y - from.y };
    setOn(p.id);
  };
  /** The place a thumb meant: the nearest one, when it lands just beside a small marker. */
  const nearest = (x: MouseEvent) => {
    let best: { id: string; far: number } | null = null;
    for (const b of plan.current?.querySelectorAll<HTMLElement>("[data-id]") ??
      []) {
      const r = b.getBoundingClientRect();
      const far = Math.hypot(
        Math.max(r.left - x.clientX, 0, x.clientX - r.right),
        Math.max(r.top - x.clientY, 0, x.clientY - r.bottom),
      );
      if (far < (best?.far ?? 14)) best = { id: b.dataset.id!, far };
    }
    return best?.id ?? null;
  };
  const move = (x: PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const to = at(x);
    put(g.id, { x: clamp(to.x + g.dx, 3, 97), y: clamp(to.y + g.dy, 3, 117) });
  };
  const keys = (x: KeyboardEvent, p: MapPlace) => {
    const by = {
      ArrowLeft: [-2, 0],
      ArrowRight: [2, 0],
      ArrowUp: [0, -2],
      ArrowDown: [0, 2],
    }[x.key];
    if (!by || !edits) return;
    x.preventDefault();
    put(p.id, { x: clamp(p.x + by[0], 3, 97), y: clamp(p.y + by[1], 3, 117) });
  };
  const [adding, setAdding] = useState(false);
  const add = async (k: PlaceKind) => {
    const kind = kindOf(k);
    const n = places.filter((p) => p.kind === k).length;
    setAdding(true);
    await tap(async () =>
      setOn(
        await addPlace(e, {
          kind: k,
          name: n ? `${kind.name} ${n + 1}` : kind.name,
          x: 50,
          y: 60,
          w: kind.w,
          h: kind.h,
          how: "",
        }),
      ),
    );
    setAdding(false);
  };
  const takeOff = () => {
    draw({ own: undefined });
    setPlacing(false);
    toast("Site plan removed", {
      label: "Undo",
      run: () => draw({ own }),
    });
  };
  const drop = async (p: MapPlace) => {
    setOn(null);
    if (!(await deletePlace(e, p.id))) return;
    toast(`${p.name} removed`, {
      label: "Undo",
      run: () => void tap(() => restorePlace(e, p)),
    });
  };

  return (
    <Page
      title="Venue map"
      intro={
        edits && "Drag things to where they’ll be. Changes save as you go."
      }
      actions={
        e.page.live && e.status !== "draft" ? (
          <Btn kind="soft" href={`${liveUrl(e)}/map`}>
            View live map
          </Btn>
        ) : (
          edits && (
            <Btn kind="soft" to={eventPath(e.id, "page?panel=pages")}>
              Show it on your page
            </Btn>
          )
        )
      }
    >
      <div className="ev-plan-wrap">
        <div className="ev-mapside">
          <div className="bar">
            <div
              className="ev-mapview"
              role="group"
              aria-label="How the map looks"
            >
              {(["2d", "3d"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={seen === v}
                  onClick={() => setSeen(v)}
                >
                  {v.toUpperCase()}
                </button>
              ))}
            </div>
            {seen === first ? (
              <p>
                <Check aria-hidden />
                Visitors see this first
              </p>
            ) : (
              edits && (
                <Btn kind="ghost" small onClick={() => draw({ first: seen })}>
                  Show visitors this first
                </Btn>
              )
            )}
          </div>
          <div
            className="ev-plan"
            data-tilt={view.t > 0 || undefined}
            data-placing={(placing && !!own) || undefined}
            ref={plan}
            onPointerDown={(x) => (thumb.current = x.pointerType === "touch")}
            onClick={(x) => {
              // Not on the way down: that thumb may be about to scroll the page.
              if (x.target === x.currentTarget)
                setOn(thumb.current ? nearest(x) : null);
            }}
            onPointerMove={move}
            onPointerUp={() => (grab.current = null)}
            onPointerCancel={() => (grab.current = null)}
          >
            <MapGround plan={e.plan} places={places} view={view} on={on} />
            {places.map((p) => {
              const Glyph = kindOf(p.kind).glyph;
              const [x, y] = view.to(p.x, p.y, TALL[p.kind]);
              return (
                <button
                  key={p.id}
                  type="button"
                  data-id={p.id}
                  data-kind={p.kind}
                  data-area={p.w > 0 ? "" : undefined}
                  aria-pressed={on === p.id}
                  title={tiny(p) ? p.name : undefined}
                  aria-label={
                    edits
                      ? `${p.name}. Press the arrow keys to move it.`
                      : p.name
                  }
                  style={{
                    left: `${x}%`,
                    top: `${(y / 120) * 100}%`,
                    ...(p.w > 0 &&
                      !view.t && {
                        width: `${p.w}%`,
                        height: `${(p.h / 120) * 100}%`,
                      }),
                  }}
                  onPointerDown={(x) => down(x, p)}
                  onFocus={() => setOn(p.id)}
                  onKeyDown={(x) => keys(x, p)}
                >
                  {tiny(p) ? (
                    <span>
                      {e.stands.find(
                        (s) => s.place === p.id || s.name === p.name,
                      )?.stand ?? p.name[0]}
                    </span>
                  ) : (
                    <>
                      <Glyph aria-hidden />
                      <span>{p.name}</span>
                    </>
                  )}
                </button>
              );
            })}
            {placing && own && !view.t && (
              <OwnPlanFrame
                own={own}
                map={plan}
                onChange={(change) => draw({ own: { ...own, ...change } })}
              />
            )}
            {!places.length && !own && (
              <p className="none">An empty yard. Start with the way in.</p>
            )}
          </div>
        </div>
        <aside aria-label="Map tools">
          {!edits ? (
            <>
              <h2 className="k-h2">{place?.name ?? "On the map"}</h2>
              {place ? (
                <p className="k-soft -mt-2 leading-relaxed">
                  {place.how || kindOf(place.kind).name}
                </p>
              ) : (
                <Pills
                  label="On the map"
                  value=""
                  onPick={setOn}
                  items={places}
                />
              )}
            </>
          ) : placing && own ? (
            <OwnPlanEditor
              flat={seen === "2d"}
              own={own}
              onChange={(change) => draw({ own: { ...own, ...change } })}
              onRemove={takeOff}
              onDone={() => setPlacing(false)}
            />
          ) : place ? (
            <div className="k-form ev-form gap-5!" key={place.id}>
              <div className="flex items-center justify-between">
                <h2 className="k-h2">{kindOf(place.kind).name}</h2>
                <button
                  type="button"
                  className="k-x"
                  aria-label="Done with this place"
                  onClick={() => setOn(null)}
                >
                  <X aria-hidden />
                </button>
              </div>
              <PlaceWords
                place={place}
                onChange={(change) => put(place.id, change)}
              />
              <Pills
                label="What is it?"
                value={place.kind}
                onPick={(kind) => put(place.id, { kind })}
                items={KINDS}
              />
              {place.w > 0 && (
                <div className="ev-ranges">
                  <label>
                    Wide
                    <input
                      type="range"
                      min={8}
                      max={92}
                      value={place.w}
                      onChange={(x) =>
                        put(place.id, { w: Number(x.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Deep
                    <input
                      type="range"
                      min={6}
                      max={70}
                      value={place.h}
                      onChange={(x) =>
                        put(place.id, { h: Number(x.target.value) })
                      }
                    />
                  </label>
                </div>
              )}
              <Btn
                kind="ghost"
                className="justify-self-start"
                onClick={() => drop(place)}
              >
                <Trash2 aria-hidden />
                Remove
              </Btn>
            </div>
          ) : (
            <>
              <OwnPlanRow
                own={own}
                onPick={(p) => {
                  draw({ own: p });
                  setSeen("2d");
                  setPlacing(true);
                }}
                onOpen={() => {
                  setSeen("2d");
                  setPlacing(true);
                }}
              />
              <h2 className="k-h2">Add to the map</h2>
              <div className="ev-kinds">
                {KINDS.map(({ glyph: Glyph, ...k }) => (
                  <button
                    key={k.id}
                    type="button"
                    data-kind={k.id}
                    disabled={adding}
                    onClick={() => add(k.id)}
                  >
                    <i>
                      <Glyph aria-hidden />
                    </i>
                    {k.name}
                  </button>
                ))}
              </div>
              {places.length > 0 && (
                <>
                  <h2 className="k-h2">On the map</h2>
                  <p className="k-soft -mt-2 leading-relaxed">
                    Tap one, here or on the map, to rename it, resize it or add
                    directions.
                  </p>
                  <Pills
                    label="On the map"
                    value=""
                    onPick={setOn}
                    items={places}
                  />
                </>
              )}
            </>
          )}
        </aside>
      </div>
    </Page>
  );
}
