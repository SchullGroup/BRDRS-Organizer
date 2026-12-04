import { useId, useState } from "react";
import { Check, ImageOff, Search } from "lucide-react";
import { inputClass } from "@/components/form/Field";
import { useBrdrsSearch } from "@/hooks/useBrdrsSearch";
import {
  formatMoney,
  formatMoneyShort,
  formatShortDate,
  plural,
  startOfToday,
  toISODate,
} from "@/lib/format";
import { tripDays } from "@/lib/itinerary";
import { cn } from "@/lib/utils";
import type { BrdrsOffering, Trip } from "@/types/trip";

interface OfferingSearchProps {
  trip: Trip;
  label: string;
  /** The day and time it's for, so it can say when free cancellation ends. */
  date?: string;
  time?: string;
  /** How many people the totals and approval limit are for. */
  going: number;
  /** Keys of the offerings picked. */
  picked: string[];
  /** Picking a picked one again unpicks it. */
  onPick: (offering: BrdrsOffering) => void;
  /** Several can be picked, like a poll's options. */
  multiple?: boolean;
  /** No more can be picked; the picked ones can still be unpicked. */
  full?: boolean;
}

const linkClass =
  "cursor-pointer rounded font-medium text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500";

/** Finds food, stays and experiences sold on BRDRS near the trip. */
export const OfferingSearch = ({
  trip,
  label,
  date,
  time,
  going,
  picked,
  onPick,
  multiple,
  full,
}: OfferingSearchProps) => {
  const id = useId();
  const [query, setQuery] = useState("");
  const [anywhere, setEverywhere] = useState(false);
  // A draft can have no destination yet, so there's nowhere to search near.
  const everywhere = anywhere || !trip.destination;
  const day = date ? tripDays(trip).indexOf(date) + 1 : 0;
  const { offerings, error, loading, retry } = useBrdrsSearch(trip.id, {
    query,
    day: day || undefined,
    time: time || undefined,
    going: Math.max(going, 1),
    nearTrip: !everywhere,
  });
  const where = everywhere ? "anywhere" : `near ${trip.destination}`;

  let status: string;
  if (error) status = error;
  else if (!offerings) status = "Searching BRDRS…";
  else if (!offerings.length) {
    status = `Nothing on BRDRS ${where}${query.trim() ? ` for “${query.trim()}”` : ""}.`;
  } else {
    status = `${plural(offerings.length, "result")} ${where}. BRDRS sells food, stays and experiences.`;
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm text-slate-700">
        {label}
      </label>
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
        />
        <input
          id={id}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // It sits in a form: Enter searches as typing does, not submits.
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          maxLength={100}
          placeholder="Restaurants, hotels, tours"
          autoComplete="off"
          aria-describedby={`${id}-status`}
          className={cn(inputClass, "pl-10 pr-28")}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute right-3.5 top-1/2 max-w-24 -translate-y-1/2 truncate text-xs text-slate-400"
        >
          {everywhere ? "Anywhere" : trip.destination}
        </span>
      </div>

      {!!offerings?.length && (
        <ul
          aria-label={`Results ${where}`}
          aria-busy={loading}
          className={cn(
            "flex max-h-72 flex-col gap-2 overflow-y-auto transition-opacity",
            loading && "opacity-60",
          )}
        >
          {offerings.map((offering) => {
            const isPicked = picked.includes(offering.key);
            return (
              <li key={offering.key}>
                <button
                  type="button"
                  aria-pressed={isPicked}
                  disabled={!isPicked && full}
                  onClick={() => onPick(offering)}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50",
                    isPicked
                      ? "border-blue-500 bg-blue-50/60"
                      : "border-slate-200 hover:border-slate-300",
                  )}
                >
                  <PickMark picked={isPicked} multiple={multiple} />
                  <OfferingImage src={offering.imageUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-slate-900">
                      {offering.title}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {[offering.category, offering.summary]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {offering.supplier} · {offering.location}
                    </span>
                    <OfferingNote
                      trip={trip}
                      offering={offering}
                      going={going}
                    />
                  </span>
                  <OfferingPrice trip={trip} offering={offering} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span
          id={`${id}-status`}
          role="status"
          className={error ? "text-red-600" : "text-slate-500"}
        >
          {status}
        </span>
        {error ? (
          <button type="button" onClick={retry} className={linkClass}>
            Try again
          </button>
        ) : (
          offerings &&
          trip.destination && (
            <button
              type="button"
              onClick={() => setEverywhere((on) => !on)}
              className={linkClass}
            >
              {everywhere
                ? `Only near ${trip.destination}`
                : "Search everywhere"}
            </button>
          )
        )}
      </div>
    </div>
  );
};

/** A radio button's look, or a checkbox's when several can be picked. */
const PickMark = ({
  picked,
  multiple,
}: {
  picked: boolean;
  multiple?: boolean;
}) =>
  multiple ? (
    <span
      aria-hidden
      className={cn(
        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border",
        picked ? "border-blue-500 bg-blue-500 text-white" : "border-slate-300",
      )}
    >
      {picked && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  ) : (
    <span
      aria-hidden
      className={cn(
        "mt-0.5 size-5 shrink-0 rounded-full border bg-white",
        picked ? "border-[6px] border-blue-500" : "border-slate-300",
      )}
    />
  );

const OfferingImage = ({ src }: { src: string | null }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span
        aria-hidden
        className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400"
      >
        <ImageOff className="size-4" />
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-12 shrink-0 rounded-lg bg-slate-100 object-cover"
    />
  );
};

/** Its price and what it's for: "₦25,000 / per person". */
export const OfferingPrice = ({
  trip,
  offering,
}: {
  trip: Trip;
  offering: BrdrsOffering;
}) => (
  <span className="shrink-0 text-right">
    <span className="block text-[15px] font-semibold tabular-nums text-slate-900">
      {formatMoney(offering.price, trip.currency)}
    </span>
    <span className="block text-xs text-slate-500">{offering.unit}</span>
  </span>
);

/** Over the approval limit, or until when it can be cancelled for free. */
const OfferingNote = ({
  trip,
  offering,
  going,
}: {
  trip: Trip;
  offering: BrdrsOffering;
  going: number;
}) => {
  if (offering.overApprovalLimit) {
    return (
      <span className="block text-xs text-amber-700">
        Over the {formatMoneyShort(trip.approvalThreshold ?? 0, trip.currency)}{" "}
        approval limit for {plural(going, "person", "people")}
      </span>
    );
  }
  const until = offering.freeCancellationUntil;
  if (!until) return null;
  return until >= toISODate(startOfToday()) ? (
    <span className="block text-xs text-green-700">
      Free cancellation until {formatShortDate(until)}
    </span>
  ) : (
    <span className="block text-xs text-slate-500">
      Free cancellation has ended
    </span>
  );
};

/** A picked offering in a list, like a poll's options. */
export const PickedOffering = ({
  trip,
  offering,
}: {
  trip: Trip;
  offering: BrdrsOffering;
}) => (
  <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-slate-200 px-3 py-2">
    <OfferingImage src={offering.imageUrl} />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[15px] text-slate-900">
        {offering.title}
      </span>
      <span className="block truncate text-xs text-slate-500">
        {offering.supplier} · {offering.location}
      </span>
    </span>
    <OfferingPrice trip={trip} offering={offering} />
  </div>
);
