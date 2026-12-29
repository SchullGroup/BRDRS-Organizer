import type { MerchArt as Kind } from "../types";

const mark = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => !/^\d+$/.test(w))
    .slice(0, 2);

/** Drawn products, the same shapes as the live shop, until the organiser adds photos. */
export function MerchArt({
  art,
  colour,
  name,
  label,
  photo,
}: {
  art: Kind;
  colour: string;
  name: string;
  label?: string;
  photo?: string;
}) {
  if (photo)
    return <img className="ev-merch-art own" src={photo} alt={label ?? ""} />;
  const n = parseInt(colour.slice(1), 16);
  const bright =
    (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 140;
  const ink = bright ? "#000" : "#fff";
  const shade = bright ? "rgb(0 0 0/.12)" : "rgb(255 255 255/.12)";
  const print = (x: number, y: number, size: number) =>
    mark(name).map((w, i) => (
      <text
        key={i}
        x={x}
        y={y + i * size * 0.9}
        fontSize={size}
        textAnchor="middle"
        fill={ink}
        fontWeight="800"
        letterSpacing={-size * 0.05}
      >
        {w}
      </text>
    ));
  return (
    <svg
      viewBox="0 0 400 400"
      className="ev-merch-art"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {art === "tee" && (
        <>
          <path
            d="M138 62 60 98 26 178l52 26 22-30v166q0 14 14 14h172q14 0 14-14V174l22 30 52-26-34-80-78-36q-20 34-62 34t-62-34Z"
            fill={colour}
          />
          <path
            d="M138 62q20 34 62 34t62-34l-14-6q-14 24-48 24t-48-24Z"
            fill={shade}
          />
          <path d="M100 174v60M300 174v60" stroke={shade} strokeWidth="5" />
          {print(200, 188, 42)}
        </>
      )}
      {art === "tote" && (
        <>
          <path
            d="M138 150V98q0-52 62-52t62 52v52"
            fill="none"
            stroke={colour}
            strokeWidth="16"
          />
          <path
            d="M138 150V98q0-52 62-52t62 52v52"
            fill="none"
            stroke={shade}
            strokeWidth="16"
          />
          <path
            d="M82 138h236l16 206q1 14-13 14H79q-14 0-13-14Z"
            fill={colour}
          />
          <path d="M82 138h236l2 20H80Z" fill={shade} />
          {print(200, 246, 44)}
        </>
      )}
      {art === "flask" && (
        <>
          <rect x="158" y="34" width="84" height="48" rx="10" fill={shade} />
          <rect
            x="158"
            y="34"
            width="84"
            height="48"
            rx="10"
            fill={colour}
            opacity=".7"
          />
          <path
            d="M150 92h100q34 22 34 66v182q0 26-26 26H142q-26 0-26-26V158q0-44 34-66Z"
            fill={colour}
          />
          <path
            d="M140 160v176"
            stroke={shade}
            strokeWidth="12"
            strokeLinecap="round"
          />
          <g transform="rotate(-90 208 250)">{print(208, 244, 38)}</g>
        </>
      )}
      {art === "cap" && (
        <>
          <path d="M70 232q0-120 130-120t130 120Z" fill={colour} />
          <path
            d="M200 112v120M136 126q-22 40-22 106M264 126q22 40 22 106"
            stroke={shade}
            strokeWidth="5"
            fill="none"
          />
          <path
            d="M56 232h288q22 26 30 54-86-26-174-26T26 286q8-28 30-54Z"
            fill={colour}
          />
          <path
            d="M56 232h288q22 26 30 54-86-26-174-26T26 286q8-28 30-54Z"
            fill={shade}
          />
          <circle cx="200" cy="110" r="9" fill={ink} />
          {print(200, 182, 30)}
        </>
      )}
      {art === "towel" && (
        <>
          <path d="M66 84q134-34 268 0v220q-134-34-268 0Z" fill={colour} />
          <path
            d="M66 118q134-34 268 0v14q-134-34-268 0ZM66 276q134-34 268 0v-14q-134-34-268 0Z"
            fill={shade}
          />
          {Array.from({ length: 18 }, (_, i) => (
            <path
              key={i}
              d={`M${74 + i * 15} ${300 - Math.sin((i / 17) * Math.PI) * 24}v22`}
              stroke={colour}
              strokeWidth="6"
              strokeLinecap="round"
            />
          ))}
          {print(200, 192, 52)}
        </>
      )}
    </svg>
  );
}
