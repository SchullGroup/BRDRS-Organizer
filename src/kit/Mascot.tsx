"use client";
import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import "./mascot.css";

export type Mood =
  | "hello" /* welcome, onboarding, help */
  | "loading" /* anything that takes more than a second */
  | "happy" /* booked, paid, approved, sent */
  | "waiting" /* pending, under review */
  | "oops" /* declined, failed, error */
  | "lost" /* page not found */
  | "looking" /* no results, nothing here yet */
  | "asleep" /* offline, paused, maintenance */
  | "travel"; /* trips, itineraries, app promos */

/** The world on <html data-world>, kept in step when it changes. */
const watch = (tell: () => void) => {
  const eye = new MutationObserver(tell);
  eye.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-world"],
  });
  return () => eye.disconnect();
};
const read = () =>
  document.documentElement.dataset.world === "mash" ? "mash" : "detty";

const BITS = [
  [-118, -96, 160, "sun"],
  [-86, -140, -220, "pop"],
  [-44, -168, 120, "sea"],
  [2, -182, -90, "hot"],
  [48, -166, 240, "sun"],
  [92, -138, -160, "sea"],
  [124, -92, 200, "pop"],
  [-136, -40, -120, "hot"],
  [138, -36, 90, "sun"],
  [-66, -108, 300, "hot"],
  [70, -104, -260, "pop"],
  [-20, -132, 60, "sun"],
  [24, -128, -40, "sea"],
] as const;

/**
 * Pim, a map pin who travels. Wears a bucket hat in Detty and Carnival feathers in Mash Up.
 * Pim is decoration: always put the same message in words next to it. Give `label` only if there are no words.
 */
export function Mascot({
  mood = "hello",
  size = 200,
  world,
  label,
  className = "",
}: {
  mood?: Mood;
  size?: number;
  world?: "detty" | "mash";
  label?: string;
  className?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const page = useSyncExternalStore(watch, read, () => "detty" as const);
  const w = world ?? page;
  const follows =
    mood === "hello" ||
    mood === "happy" ||
    mood === "oops" ||
    mood === "travel";

  // Pim's eyes follow the pointer.
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      !follows ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !matchMedia("(hover: hover)").matches
    )
      return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect(),
          dx = e.clientX - r.left - r.width / 2,
          dy = e.clientY - r.top - r.height * 0.4,
          d = Math.hypot(dx, dy) || 1,
          k = Math.min(1, d / 180);
        el.style.setProperty("--lx", String((dx / d) * k));
        el.style.setProperty("--ly", String((dy / d) * k));
      });
    };
    addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", move);
    };
  }, [follows]);

  const poke = () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ref.current?.animate(
      [
        { transform: "none" },
        { transform: "scale(1.1,.86)", offset: 0.2 },
        { transform: "translateY(-14%) scale(.95,1.06)", offset: 0.5 },
        { transform: "scale(1.06,.94)", offset: 0.8 },
        { transform: "none" },
      ],
      { duration: 620, easing: "cubic-bezier(.36,0,.3,1)" },
    );
  };
  const shut = mood === "asleep",
    glasses = mood === "looking";
  const arm = {
    fill: "none",
    stroke: "var(--deep)",
    strokeWidth: 15,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg
      ref={ref}
      className={`pim ${className}`}
      data-mood={mood}
      data-world={w}
      width={size}
      height={size * 1.12}
      viewBox="-50 -52 300 336"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      onPointerDown={poke}
    >
      <defs>
        <linearGradient id={`${id}g`} x1="0.2" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="var(--a)" />
          <stop offset="1" stopColor="var(--b)" />
        </linearGradient>
        <clipPath id={`${id}f`}>
          <circle cx="100" cy="92" r="49" />
        </clipPath>
      </defs>
      <g className="route">
        <path
          d="M-80 250H320"
          stroke="#fff"
          strokeOpacity=".5"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray="0.1 18"
        />
      </g>
      <ellipse
        className="shadow"
        cx="100"
        cy="236"
        rx="38"
        ry="7"
        fill="var(--a)"
        fillOpacity=".38"
      />
      <g>
        {BITS.map(([x, y, r, c], i) => (
          <rect
            key={i}
            className="bit"
            x="94"
            y="60"
            width={i % 3 ? 12 : 9}
            height={i % 3 ? 7 : 9}
            rx={i % 3 ? 2 : 5}
            fill={`var(--${c})`}
            style={{
              ["--x" as string]: `${x}px`,
              ["--y" as string]: `${y}px`,
              ["--r" as string]: `${r}deg`,
              ["--d" as string]: `${i * 22}ms`,
            }}
          />
        ))}
      </g>
      <g className="all">
        <g className="body">
          {w === "mash" && (
            <g className="plume">
              {[-66, -44, -22, 0, 22, 44, 66].map((d, i) => (
                <g key={d} transform={`rotate(${d} 100 74)`}>
                  <path
                    d="M100 48C80 24 82-18 100-44C118-18 120 24 100 48Z"
                    fill={
                      [
                        "#8b3dff",
                        "#ffc53d",
                        "#3fe0c5",
                        "#ff8a4c",
                        "#3fe0c5",
                        "#ffc53d",
                        "#8b3dff",
                      ][i]
                    }
                  />
                  <path
                    d="M100 46V-26"
                    stroke="#fff"
                    strokeOpacity=".5"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="100"
                    cy="-16"
                    r="6.500"
                    fill="#fff"
                    fillOpacity=".85"
                  />
                </g>
              ))}
            </g>
          )}
          {/* the pin */}
          <path
            d="M100 222C86 204 32 152 32 92a68 68 0 1 1 136 0c0 60-54 112-68 130Z"
            fill={`url(#${id}g)`}
            stroke={`url(#${id}g)`}
            strokeWidth="9"
            strokeLinejoin="round"
          />
          <path
            d="M46 66C54 44 72 32 92 29"
            fill="none"
            stroke="#fff"
            strokeOpacity=".5"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle cx="100" cy="92" r="52" fill="#fff6e9" />
          {/* face */}
          <g clipPath={`url(#${id}f)`}>
            <ellipse
              cx="66"
              cy="109"
              rx="10"
              ry="7"
              fill="var(--hot)"
              fillOpacity=".62"
            />
            <ellipse
              cx="134"
              cy="109"
              rx="10"
              ry="7"
              fill="var(--hot)"
              fillOpacity=".62"
            />
          </g>
          <g className="look">
            {shut ? (
              <g
                fill="none"
                stroke="#17130f"
                strokeWidth="5.500"
                strokeLinecap="round"
              >
                <path d="M71 90c4 6 15 6 19 0" />
                <path d="M110 90c4 6 15 6 19 0" />
              </g>
            ) : (
              <g className="blink">
                <ellipse
                  cx="81"
                  cy="88"
                  rx="9.500"
                  ry="12.500"
                  fill="#17130f"
                />
                <ellipse
                  cx="119"
                  cy="88"
                  rx="9.500"
                  ry="12.500"
                  fill="#17130f"
                />
                <circle cx="84.500" cy="83" r="3.600" fill="#fff" />
                <circle cx="122.500" cy="83" r="3.600" fill="#fff" />
              </g>
            )}
            {mood === "oops" && (
              <g
                fill="none"
                stroke="#17130f"
                strokeWidth="4.500"
                strokeLinecap="round"
              >
                <path d="M69 70l15-5" />
                <path d="M131 70l-15-5" />
              </g>
            )}
            {mood === "waiting" && (
              <g
                fill="none"
                stroke="#17130f"
                strokeWidth="4.500"
                strokeLinecap="round"
              >
                <path d="M71 68h15" />
                <path d="M113 64l15 3" />
              </g>
            )}
          </g>
          {mood === "happy" || mood === "hello" || mood === "travel" ? (
            <g>
              <path
                d={
                  mood === "happy"
                    ? "M80 108c0 27 40 27 40 0Z"
                    : "M85 109c0 19 30 19 30 0Z"
                }
                fill="#17130f"
                stroke="#17130f"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              <path
                d={
                  mood === "happy"
                    ? "M89 122c5-5 17-5 22 0-5 6-17 6-22 0Z"
                    : "M92 119c4-4 12-4 16 0-4 4-12 4-16 0Z"
                }
                fill="#ff6d6d"
              />
            </g>
          ) : mood === "oops" ? (
            <path
              d="M86 118c5-7 9 5 14-1s9 5 14-1"
              fill="none"
              stroke="#17130f"
              strokeWidth="5"
              strokeLinecap="round"
            />
          ) : mood === "waiting" ? (
            <path
              d="M90 117h18"
              fill="none"
              stroke="#17130f"
              strokeWidth="5"
              strokeLinecap="round"
            />
          ) : mood === "lost" || mood === "asleep" ? (
            <ellipse cx="100" cy="116" rx="6" ry="5" fill="#17130f" />
          ) : mood === "loading" ? (
            <path
              d="M88 111c4 9 20 9 24 0"
              fill="none"
              stroke="#17130f"
              strokeWidth="5"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M92 124c4 4 12 4 16 0"
              fill="none"
              stroke="#17130f"
              strokeWidth="5"
              strokeLinecap="round"
            />
          )}
          {/* hat, or headpiece */}
          {w === "detty" ? (
            <g>
              <path d="M52 40C54 8 74-8 100-8s46 16 48 48Z" fill="#ff8a4c" />
              <path
                d="M56 27h88c2 4 4 9 4 13H52c0-4 2-9 4-13Z"
                fill="#17130f"
              />
              <path
                d="M58 38l8-9 8 9 8-9 8 9 10-9 10 9 8-9 8 9 8-9 8 9"
                fill="none"
                stroke="#ffc53d"
                strokeWidth="3.500"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx="78" cy="12" r="5" fill="#fff6e9" />
              <circle cx="100" cy="6" r="5" fill="#fff6e9" />
              <circle cx="122" cy="12" r="5" fill="#fff6e9" />
              <path
                d="M50 38c-12 4-24 13-28 22 22-9 50-14 78-14s56 5 78 14c-4-9-16-18-28-22-30-6-70-6-100 0Z"
                fill="#ff8a4c"
              />
              <path
                d="M26 57c22-8 48-12 74-12s52 4 74 12"
                fill="none"
                stroke="#c9541a"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g>
              <path
                d="M50 58C58 34 78 24 100 24s42 10 50 34c-16-9-33-13-50-13s-34 4-50 13Z"
                fill="#ffc53d"
              />
              <path
                d="M100 20l9 14-9 14-9-14Z"
                fill="#3fe0c5"
                stroke="#fff6e9"
                strokeWidth="2.500"
                strokeLinejoin="round"
              />
              <circle cx="76" cy="41" r="4.500" fill="#ff3d7f" />
              <circle cx="124" cy="41" r="4.500" fill="#ff3d7f" />
              <circle cx="61" cy="50" r="3.500" fill="#8b3dff" />
              <circle cx="139" cy="50" r="3.500" fill="#8b3dff" />
            </g>
          )}
          {/* what Pim is holding, and arms on top */}
          {mood === "lost" && (
            <g className="paper">
              <path
                d="M44 132l37 8 38-8 37 8v54l-37-8-38 8-37-8Z"
                fill="#fff6e9"
                stroke="#e8d9c2"
                strokeWidth="2.500"
                strokeLinejoin="round"
              />
              <path
                d="M81 140v54M119 132v54"
                stroke="#e8d9c2"
                strokeWidth="2.500"
              />
              <path
                d="M54 150c12 14 20-4 32 10s24 10 34-2 14 6 24 14"
                fill="none"
                stroke="var(--b)"
                strokeWidth="4.500"
                strokeLinecap="round"
                strokeDasharray="1 9"
              />
              <path
                d="M58 172l9 9M67 172l-9 9"
                stroke="#ff5a3c"
                strokeWidth="4.500"
                strokeLinecap="round"
              />
            </g>
          )}
          {glasses && (
            <g>
              <rect
                x="57"
                y="68"
                width="38"
                height="42"
                rx="17"
                fill="#17130f"
              />
              <rect
                x="105"
                y="68"
                width="38"
                height="42"
                rx="17"
                fill="#17130f"
              />
              <rect
                x="90"
                y="78"
                width="20"
                height="13"
                rx="6"
                fill="#17130f"
              />
              <circle cx="76" cy="89" r="12.500" fill="var(--a)" />
              <circle cx="124" cy="89" r="12.500" fill="var(--a)" />
              <g className="glint" fill="#fff" fillOpacity=".85">
                <circle cx="74" cy="85" r="4.500" />
                <circle cx="122" cy="85" r="4.500" />
              </g>
            </g>
          )}
          {mood === "oops" && (
            <path
              className="drop"
              d="M157 58c6 8 9 12 9 16a9 9 0 0 1-18 0c0-4 3-8 9-16Z"
              fill="#8fd6ff"
            />
          )}
        </g>
        {mood === "travel" && (
          <g className="case">
            <path
              d="M186 160v-16h22v16"
              fill="none"
              stroke="#fff6e9"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            <rect
              x="166"
              y="158"
              width="62"
              height="66"
              rx="13"
              fill="var(--sun)"
            />
            <path d="M182 158v66M212 158v66" stroke="#c98a00" strokeWidth="5" />
            <circle cx="197" cy="190" r="10" fill="#fff6e9" />
            <path
              d="M197 184l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1Z"
              fill="var(--b)"
            />
            <circle cx="180" cy="228" r="6" fill="#fff6e9" />
            <circle cx="214" cy="228" r="6" fill="#fff6e9" />
          </g>
        )}
        <g className="armL">
          <g className="mv">
            <path d="M40 122C24 132 16 146 14 160" {...arm} />
          </g>
        </g>
        <g className="armR">
          <g className="mv">
            <path d="M160 122c16 10 24 24 26 38" {...arm} />
          </g>
        </g>
        {mood === "waiting" && (
          <g>
            <path
              d="M200 68v-8M195 59h10"
              stroke="var(--sun)"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="200" cy="86" r="20" fill="var(--sun)" />
            <circle cx="200" cy="86" r="14" fill="#fff6e9" />
            <path
              className="tick"
              d="M200 86v-9"
              stroke="#e0115f"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M200 86l6 3"
              stroke="#17130f"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </g>
        )}
        {shut && (
          <g
            fill="none"
            stroke="#fff"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {(w === "mash"
              ? [
                  [206, 26, 0, 1],
                  [222, -6, 1.2, 1.3],
                ]
              : [
                  [176, 26, 0, 1],
                  [196, -2, 1.2, 1.3],
                ]
            ).map(([x, y, d, k]) => (
              <path
                key={d}
                className="zed"
                style={{ ["--d" as string]: d }}
                d={`M${x} ${y}h${16 * k}l${-16 * k} ${18 * k}h${16 * k}`}
              />
            ))}
          </g>
        )}
      </g>
    </svg>
  );
}
