import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { CalendarDays, CloudOff, Lock } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Stepper } from "@/components/ui/Stepper";
import { Switch } from "@/components/ui/Switch";
import { tripPath } from "@/config/navigation";
import { useAction } from "@/hooks/useAction";
import {
  formatDateRange,
  formatMoney,
  formatWeekdayDate,
  plural,
} from "@/lib/format";
import { timeLabel, tripDays } from "@/lib/itinerary";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/services/api/client";
import type {
  ImportFrom,
  ImportPlan,
  ImportPreview,
} from "@/services/itinerary";
import { useTrips } from "@/stores/trips-context";
import type { PlanCategory } from "@/types/trip";
import { importFrom } from "./import-path";

/** The import is step 1; the draft's own form takes over from step 2. */
const STEPS = ["Review itinerary", "Budget & guardrails", "Invite people"];

/** 208,000 → 200,000: a friendly budget to suggest, rounded down. */
function suggestBudget(total: number) {
  if (total < 1000) return Math.round(total);
  const step = 10 ** (Math.floor(Math.log10(total)) - 1);
  return Math.floor(total / step) * step;
}

export const ImportPage = () => {
  const [params] = useSearchParams();
  const from = useMemo(() => importFrom(params), [params]);
  if (!from) return <Navigate to="/trips" replace />;
  // A different itinerary starts the page over.
  return <ImportLoader key={params.toString()} from={from} />;
};

const ImportLoader = ({ from }: { from: ImportFrom }) => {
  const { importPreview } = useTrips();
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    importPreview(from).then(
      (loaded) => current && setPreview(loaded),
      (failure: unknown) => current && setError(failure),
    );
    return () => {
      current = false;
    };
  }, [importPreview, from, attempt]);

  if (preview) return <ImportReview from={from} preview={preview} />;
  if (error) {
    return (
      <PageMessage
        icon={CloudOff}
        title="We couldn't open that itinerary"
        text={errorMessage(error, "Something went wrong on our side.")}
        action={
          <Button
            variant="outline"
            onClick={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        }
      />
    );
  }
  return <PageLoading label="Loading the itinerary…" />;
};

type DayPlan = ImportPlan & { day: number };

const ImportReview = ({
  from,
  preview,
}: {
  from: ImportFrom;
  preview: ImportPreview;
}) => {
  const { importItinerary } = useTrips();
  const navigate = useNavigate();
  const { pending, error, run } = useAction();
  const [saving, setSaving] = useState<"draft" | "next" | null>(null);
  const plans: DayPlan[] = preview.days.flatMap((d) =>
    d.plans.map((p) => ({ ...p, day: d.day })),
  );
  const [name, setName] = useState(preview.title);
  const [startDate, setStartDate] = useState(preview.startDate ?? "");
  const [endDate, setEndDate] = useState(preview.endDate ?? "");
  const [changingDates, setChangingDates] = useState(!preview.startDate);
  const [selected, setSelected] = useState(() => plans.map((p) => p.id));
  const [polls, setPolls] = useState<string[]>([]);
  const [day, setDay] = useState(() =>
    String(preview.days.find((d) => d.plans.length)?.day ?? 1),
  );
  const [errors, setErrors] = useState<{
    name?: string;
    dates?: string;
    plans?: string;
  }>({});

  const money = (amount: number) => formatMoney(amount, preview.currency);
  const datesOk = !!startDate && !!endDate && endDate >= startDate;
  const dayCount = datesOk ? tripDays({ startDate, endDate }).length : null;
  // Plans on days past the new end don't come over.
  const fits = (p: DayPlan) => !dayCount || p.day <= dayCount;
  const coming = plans.filter((p) => selected.includes(p.id) && fits(p));
  const outside = plans.filter((p) => selected.includes(p.id) && !fits(p));
  const shown = plans.filter((p) => String(p.day) === day);

  const costs = new Map<PlanCategory, { count: number; amount: number }>();
  for (const plan of coming) {
    const row = costs.get(plan.category) ?? { count: 0, amount: 0 };
    costs.set(plan.category, {
      count: row.count + 1,
      amount: row.amount + plan.pricePerPerson,
    });
  }
  const total = coming.reduce((sum, p) => sum + p.pricePerPerson, 0);
  const suggested = suggestBudget(total);

  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const check = () => {
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Give the trip a name";
    else if (name.trim().length > 120)
      next.name = "Keep it under 120 characters";
    if (!startDate || !endDate)
      next.dates = "Choose when the trip starts and ends";
    else if (endDate < startDate)
      next.dates = "End the trip on or after the day it starts";
    if (!coming.length) next.plans = "Choose at least one plan to bring over";
    setErrors(next);
    if (next.dates) setChangingDates(true);
    return !Object.keys(next).length;
  };

  const submit = async (kind: "draft" | "next") => {
    if (!check()) return;
    setSaving(kind);
    let tripId = "";
    const done = await run(async () => {
      const result = await importItinerary({
        from,
        name: name.trim(),
        startDate,
        endDate,
        planIds: coming.map((p) => p.id),
        pollPlanIds: polls.filter((id) => coming.some((p) => p.id === id)),
        // Filled in on the next step, to check or change.
        budgetPerPerson: kind === "next" && suggested ? suggested : null,
      });
      tripId = result.tripId;
    }, "We couldn't import the itinerary. Try again.");
    setSaving(null);
    if (!done) return;
    navigate(
      kind === "next"
        ? `${tripPath(tripId, "edit")}?step=budget`
        : tripPath(tripId, "itinerary"),
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Import a solo itinerary"
        description="Check what comes over to the group. You can change all of it later."
        actions={
          <Button
            variant="outline"
            disabled={pending}
            isLoading={saving === "draft"}
            onClick={() => void submit("draft")}
          >
            Save draft
          </Button>
        }
      />
      <Stepper steps={STEPS} current={1} />
      <FormAlert message={error} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        <section
          aria-labelledby="import-plans-title"
          className="overflow-hidden rounded-xl border border-slate-200"
        >
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="import-plans-title"
                className="font-semibold text-slate-900"
              >
                Plans from “{preview.title}”
              </h2>
              <button
                type="button"
                onClick={() =>
                  setSelected(
                    selected.length === plans.length
                      ? []
                      : plans.map((p) => p.id),
                  )
                }
                className="shrink-0 cursor-pointer rounded text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {selected.length === plans.length ? "Clear all" : "Select all"}
              </button>
            </div>
            {preview.sharedBy && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Shared by {preview.sharedBy}. Plans, times and places come over;
                their prices and bookings don't.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
              {preview.days.length > 0 && (
                <SegmentedTabs
                  label="Day"
                  options={preview.days.map((d) => ({
                    value: String(d.day),
                    label: `Day ${d.day}`,
                  }))}
                  value={day}
                  onChange={setDay}
                  className="min-w-0"
                />
              )}
              <p
                aria-live="polite"
                className="ml-auto shrink-0 whitespace-nowrap text-sm text-slate-500"
              >
                {coming.length} of {plural(plans.length, "plan")} selected
              </p>
            </div>
            {errors.plans && (
              <p role="alert" className="text-xs text-red-600">
                {errors.plans}
              </p>
            )}
          </div>

          {shown.length ? (
            <PlanRows
              plans={shown}
              selected={selected}
              polls={polls}
              fits={fits}
              money={money}
              onSelect={(id) => {
                setSelected((s) => toggle(s, id));
                setErrors((x) => ({ ...x, plans: undefined }));
              }}
              onPoll={(id) => setPolls((p) => toggle(p, id))}
            />
          ) : (
            <p className="border-t border-slate-200 py-10 text-center text-sm text-slate-500">
              Nothing planned for this day.
            </p>
          )}

          {preview.privateNotes > 0 && (
            <div className="flex items-center gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <Lock aria-hidden className="size-4 shrink-0 text-slate-400" />
              <p className="min-w-0 flex-1 text-sm text-slate-600">
                {preview.privateNotes === 1
                  ? "1 private note stays"
                  : `${preview.privateNotes} private notes stay`}{" "}
                on your solo itinerary. The group never sees them.
              </p>
              <Badge tone="neutral">Not imported</Badge>
            </div>
          )}

          <DatesRow
            preview={preview}
            changing={changingDates}
            startDate={startDate}
            endDate={endDate}
            error={errors.dates}
            outside={outside.length}
            onChange={() => setChangingDates(true)}
            onStart={(date) => {
              setStartDate(date);
              setErrors((x) => ({ ...x, dates: undefined }));
            }}
            onEnd={(date) => {
              setEndDate(date);
              setErrors((x) => ({ ...x, dates: undefined }));
            }}
          />
        </section>

        <aside className="flex flex-col gap-5">
          <section className="rounded-xl border border-slate-200 p-4">
            <h2 className="mb-3 font-semibold text-slate-900">
              New group trip
            </h2>
            <Field
              label="Trip name"
              hint={
                name.trim() !== preview.title
                  ? `Was “${preview.title}”`
                  : undefined
              }
              error={errors.name}
            >
              {(control) => (
                <input
                  {...control}
                  maxLength={120}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErrors((x) => ({ ...x, name: undefined }));
                  }}
                  className={inputClass}
                />
              )}
            </Field>
            <p className="mt-3 text-sm text-slate-600">
              {[
                preview.destination,
                datesOk && formatDateRange(startDate, endDate),
                dayCount && plural(dayCount - 1, "night"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-900">Cost per person</h2>
              <Badge tone="neutral">Estimate</Badge>
            </div>
            {preview.sharedBy ? (
              <p className="text-sm text-slate-500">
                Prices don't come over from someone else's itinerary. Set the
                budget in the next step.
              </p>
            ) : (
              <>
                <dl className="flex flex-col gap-2 text-sm">
                  {[...costs].map(([category, row]) => (
                    <div key={category} className="flex justify-between gap-3">
                      <dt className="text-slate-500">
                        {category}
                        {row.count > 1 && ` (${row.count})`}
                      </dt>
                      <dd className="tabular-nums text-slate-900">
                        {money(row.amount)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-slate-200 pt-3">
                  <p className="text-sm text-slate-600">About</p>
                  <p className="text-xl font-semibold tabular-nums text-slate-900">
                    {money(total)}
                  </p>
                </div>
                {suggested > 0 && (
                  <p className="mt-2 text-xs text-slate-500">
                    We'll suggest {money(suggested)} as the budget in the next
                    step.
                  </p>
                )}
              </>
            )}
          </section>

          <section className="flex gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
            <Lock
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-blue-600"
            />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Nothing is charged yet
              </h2>
              <p className="text-sm text-slate-600">
                Bookings stay yours until you lock them for the group.
              </p>
            </div>
          </section>
        </aside>
      </div>

      <div className="flex flex-wrap justify-between gap-3">
        <Button variant="outline" onClick={() => navigate("/trips")}>
          Back
        </Button>
        <Button
          disabled={pending}
          isLoading={saving === "next"}
          onClick={() => void submit("next")}
        >
          Continue to budget & guardrails
        </Button>
      </div>
    </div>
  );
};

const cell = "px-4 py-3.5";
const headCell =
  "whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500";

const PlanRows = ({
  plans,
  selected,
  polls,
  fits,
  money,
  onSelect,
  onPoll,
}: {
  plans: DayPlan[];
  selected: string[];
  polls: string[];
  fits: (plan: DayPlan) => boolean;
  money: (amount: number) => string;
  onSelect: (id: string) => void;
  onPoll: (id: string) => void;
}) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-170 border-t border-slate-200">
      <thead className="bg-slate-50">
        <tr className="border-b border-slate-200">
          <th scope="col" className={headCell}>
            <span className="sr-only">Bring over</span>
          </th>
          <th scope="col" className={headCell}>
            Time
          </th>
          <th scope="col" className={headCell}>
            Plan
          </th>
          <th scope="col" className={headCell}>
            Per person
          </th>
          <th scope="col" className={headCell}>
            Your booking
          </th>
          <th scope="col" className={headCell}>
            <span className="sr-only">Turn into a poll</span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {plans.map((plan) => {
          const on = selected.includes(plan.id);
          const poll = on && polls.includes(plan.id);
          const id = `import-${plan.id}`;
          return (
            <tr key={plan.id} className={cn(!on && "text-slate-400")}>
              <td className={cn(cell, "w-10")}>
                <input
                  id={id}
                  type="checkbox"
                  checked={on}
                  onChange={() => onSelect(plan.id)}
                  className="size-4.5 cursor-pointer accent-blue-500"
                />
              </td>
              <td
                className={cn(
                  cell,
                  "whitespace-nowrap text-[15px]",
                  on && "text-slate-900",
                )}
              >
                {plan.time ? timeLabel(plan.time) : "All day"}
              </td>
              <td className={cell}>
                <label
                  htmlFor={id}
                  className={cn(
                    "block cursor-pointer text-[15px]",
                    on && "text-slate-900",
                  )}
                >
                  {plan.title}
                </label>
                <p className="text-xs text-slate-500">
                  {plan.category}
                  {!on && " · left out"}
                  {on && !fits(plan) && " · after the trip ends, so left out"}
                </p>
              </td>
              <td
                className={cn(
                  cell,
                  "whitespace-nowrap text-[15px] tabular-nums",
                  on && "text-slate-900",
                )}
              >
                {plan.pricePerPerson ? money(plan.pricePerPerson) : "—"}
              </td>
              <td className={cell}>
                <Badge tone={plan.booked && on ? "warning" : "neutral"}>
                  {plan.bookingLabel}
                </Badge>
                {on && (poll || plan.bookingNote) && (
                  <p
                    className={cn(
                      "mt-1 text-xs",
                      poll ? "text-blue-600" : "text-slate-500",
                    )}
                  >
                    {poll
                      ? "Becomes a poll, with this as the first option"
                      : plan.bookingNote}
                  </p>
                )}
              </td>
              <td className={cn(cell, "w-16")}>
                {on && (
                  <Switch
                    checked={poll}
                    onCheckedChange={() => onPoll(plan.id)}
                    aria-label={`Turn ${plan.title} into a poll`}
                    title="Turn into a poll"
                  />
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

const DatesRow = ({
  preview,
  changing,
  startDate,
  endDate,
  error,
  outside,
  onChange,
  onStart,
  onEnd,
}: {
  preview: ImportPreview;
  changing: boolean;
  startDate: string;
  endDate: string;
  error?: string;
  outside: number;
  onChange: () => void;
  onStart: (date: string) => void;
  onEnd: (date: string) => void;
}) => (
  <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3.5">
    {changing ? (
      <>
        <p className="text-sm text-slate-600">
          {preview.startDate
            ? "When the group trip is. Plans keep their day number."
            : "Your itinerary has no dates yet. Choose when the group trip is."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" error={error}>
            {(control) => (
              <input
                {...control}
                type="date"
                value={startDate}
                onChange={(e) => onStart(e.target.value)}
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Ends">
            {(control) => (
              <input
                {...control}
                type="date"
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => onEnd(e.target.value)}
                className={inputClass}
              />
            )}
          </Field>
        </div>
      </>
    ) : (
      <div className="flex items-center gap-3">
        <CalendarDays aria-hidden className="size-4 shrink-0 text-slate-400" />
        <p className="min-w-0 flex-1 text-sm text-slate-600">
          Dates come from your itinerary: {formatWeekdayDate(startDate)} –{" "}
          {formatWeekdayDate(endDate)}, {endDate.slice(0, 4)}
        </p>
        <button
          type="button"
          onClick={onChange}
          className="shrink-0 cursor-pointer rounded text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Change
        </button>
      </div>
    )}
    {outside > 0 && (
      <p className="text-xs text-amber-700">
        {outside === 1
          ? "1 plan is after the trip ends, so it won't come over."
          : `${outside} plans are after the trip ends, so they won't come over.`}
      </p>
    )}
  </div>
);
