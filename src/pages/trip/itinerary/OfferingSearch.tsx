import { useId, useState } from "react";
import { Check, ImageOff, Search } from "lucide-react";
import { inputClass } from "@/components/form/Field";
import { textLinkClass } from "@/components/ui/link-styles";
import { useBrdrsSearch } from "@/hooks/useBrdrsSearch";
import {
  formatMoney,
  formatShortDate,
  plural,
  startOfToday,
  toISODate,
} from "@/components/format";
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
    status = `${plural(offerings.length, "result")} ${where}.`;
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="o-label">
        {label}
      </label>
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-4.5 top-1/2 size-5 -translate-y-1/2 text-(--faint)"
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
          placeholder="Food, stays, things to do"
          autoComplete="off"
          aria-describedby={`${id}-status`}
          className={cn(inputClass, "pl-12.5 pr-28")}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute right-4 top-1/2 max-w-24 -translate-y-1/2 truncate text-[14px] text-(--faint)"
        >
          {everywhere ? "Anywhere" : trip.destination}
        </span>
      </div>

      {!!offerings?.length && (
        <ul
          aria-label={`Results ${where}`}
          aria-busy={loading}
          className={cn(
            "relative flex max-h-72 flex-col gap-2 overflow-y-auto transition-opacity",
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
                    "flex w-full cursor-pointer items-center gap-3.5 rounded-(--r) p-3 text-left transition-shadow disabled:cursor-not-allowed disabled:opacity-50",
                    "focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-(--ink)",
                    isPicked
                      ? "bg-(--tint) shadow-[inset_0_0_0_2.5px_var(--ink)]"
                      : "shadow-[inset_0_0_0_1.5px_var(--line)] hover:shadow-[inset_0_0_0_1.5px_var(--line-2)]",
                  )}
                >
                  <PickMark picked={isPicked} multiple={multiple} />
                  <OfferingImage src={offering.imageUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-(--text) sm:truncate">
                      {offering.title}
                    </span>
                    <span className="block text-[14px] text-(--soft)">
                      {offering.supplier}, {offering.location}
                    </span>
                    <span className="block text-[14px] text-(--soft) sm:hidden">
                      <b className="font-semibold tabular-nums text-(--text)">
                        {formatMoney(offering.price, trip.currency)}
                      </b>{" "}
                      {offering.unit}
                    </span>
                    <OfferingNote
                      trip={trip}
                      offering={offering}
                      going={going}
                    />
                  </span>
                  <span className="shrink-0 max-sm:hidden">
                    <OfferingPrice trip={trip} offering={offering} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]">
        <span
          id={`${id}-status`}
          role="status"
          className={error ? "text-(--bad)" : "text-(--soft)"}
        >
          {status}
        </span>
        {error ? (
          <button type="button" onClick={retry} className={textLinkClass}>
            Try again
          </button>
        ) : (
          offerings &&
          trip.destination && (
            <button
              type="button"
              onClick={() => setEverywhere((on) => !on)}
              className={textLinkClass}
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
        "flex size-6 shrink-0 items-center justify-center rounded-lg border-2",
        picked ? "border-(--blue) bg-(--blue) text-white" : "border-(--line-2)",
      )}
    >
      {picked && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  ) : (
    <span
      aria-hidden
      className={cn(
        "size-5.5 shrink-0 rounded-full border-2",
        picked ? "border-[7px] border-(--ink)" : "border-(--line-2)",
      )}
    />
  );

const OfferingImage = ({ src }: { src: string | null }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span
        aria-hidden
        className="flex size-14 shrink-0 items-center justify-center rounded-[13px] bg-(--raise) text-(--faint)"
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
      className="size-14 shrink-0 rounded-[13px] bg-(--raise) object-cover"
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
    <span className="block text-[15px] font-semibold tabular-nums text-(--text)">
      {formatMoney(offering.price, trip.currency)}
    </span>
    <span className="block text-[14px] text-(--soft)">{offering.unit}</span>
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
      <span className="block text-[14px] text-(--warn)">
        Over the {formatMoney(trip.approvalThreshold ?? 0, trip.currency)} limit
        for {plural(going, "person", "people")}
      </span>
    );
  }
  const until = offering.freeCancellationUntil;
  if (!until) return null;
  return until >= toISODate(startOfToday()) ? (
    <span className="block text-[14px] text-(--good)">
      Free cancellation until {formatShortDate(until)}
    </span>
  ) : (
    <span className="block text-[14px] text-(--soft)">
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
  <div className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] bg-(--raise) px-3 py-2">
    <OfferingImage src={offering.imageUrl} />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[15px] text-(--text)">
        {offering.title}
      </span>
      <span className="block truncate text-[14px] text-(--soft)">
        {offering.supplier}, {offering.location}
      </span>
    </span>
    <OfferingPrice trip={trip} offering={offering} />
  </div>
);
