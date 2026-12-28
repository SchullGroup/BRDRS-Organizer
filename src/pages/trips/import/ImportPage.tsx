import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Lock } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Stepper } from "@/components/ui/Stepper";
import { SectionCard } from "@/components/ui/SectionCard";
import { textLinkClass } from "@/components/ui/link-styles";
import { tripPath } from "@/config/navigation";
import { useAction } from "@/hooks/useAction";
import {
  formatDateRange,
  formatMoney,
  plain,
  plural,
  timeLabel,
} from "@/components/format";
import { Lines, Notice } from "@/kit/kit";
import { tripDays } from "@/lib/itinerary";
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
const STEPS = ["Choose what to bring", "Money and rules", "Invite people"];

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
        mood="oops"
        title="We couldn’t open that itinerary"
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
  return <PageLoading label="Unpacking your itinerary" />;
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
    if (!startDate || !endDate) next.dates = "Choose the first and last day";
    else if (endDate < startDate)
      next.dates = "The last day can’t be before the first";
    if (!coming.length) next.plans = "Choose at least one plan to bring";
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
    }, "We couldn’t import the itinerary. Try again.");
    setSaving(null);
    if (!done) return;
    navigate(
      kind === "next"
        ? `${tripPath(tripId, "edit")}?step=budget`
        : tripPath(tripId, "itinerary"),
    );
  };

  const allOn = selected.length === plans.length;

  return (
    <div className="k-page">
      <PageHeader
        title="Import a solo trip"
        description={`Choose what to bring from “${preview.title}”. You can change all of it later.`}
        actions={
          <Button
            variant="outline"
            disabled={pending}
            isLoading={saving === "draft"}
            onClick={() => void submit("draft")}
          >
            Save as a draft
          </Button>
        }
      />
      <Stepper steps={STEPS} current={1} />
      <FormAlert message={error} />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,23rem)] lg:grid-rows-[auto_1fr]">
        <div className="grid min-w-0 gap-5">
          <SectionCard
            flush
            title={`${coming.length} of ${plural(plans.length, "plan")} coming`}
            action={
              <button
                type="button"
                onClick={() => setSelected(allOn ? [] : plans.map((p) => p.id))}
                className={textLinkClass}
              >
                {allOn ? "Untick them all" : "Tick them all"}
              </button>
            }
          >
            <div className="grid gap-4 px-6 pb-5">
              {preview.sharedBy && (
                <Notice title={`${preview.sharedBy} shared this`}>
                  You get their plans, times and places, but not their prices or
                  bookings.
                </Notice>
              )}
              {preview.days.length > 0 && (
                <SegmentedTabs
                  label="Day"
                  options={preview.days.map((d) => ({
                    value: String(d.day),
                    label: `Day ${d.day}`,
                  }))}
                  value={day}
                  onChange={setDay}
                />
              )}
              {errors.plans && (
                <p role="alert" className="o-err">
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
              <p className="border-t border-(--line) px-6 py-5 text-(--soft)">
                Nothing planned for this day.
              </p>
            )}

            {preview.privateNotes > 0 && (
              <p className="flex items-center gap-3 border-t border-(--line) px-6 py-4.5 text-[15px] text-(--soft)">
                <Lock aria-hidden className="size-5 shrink-0" />
                {preview.privateNotes === 1
                  ? "Your private note stays"
                  : `Your ${preview.privateNotes} private notes stay`}{" "}
                with you. The group never sees them.
              </p>
            )}
          </SectionCard>
        </div>

        <aside className="grid gap-5 lg:row-span-2">
          <SectionCard title="Your group trip">
            <div className="grid grid-cols-1 gap-6">
              <Field
                label="Trip name"
                hint={
                  name.trim() !== preview.title
                    ? `It was called “${preview.title}”`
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
              <Dates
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
            </div>
          </SectionCard>

          <SectionCard title="Roughly, each person">
            {preview.sharedBy ? (
              <p className="text-(--soft)">
                Prices don’t come over from someone else’s plans. You’ll set
                what each person pays next.
              </p>
            ) : (
              <>
                <p className="font-display text-[44px] leading-none font-extrabold tracking-[-0.05em] tabular-nums">
                  {money(total)}
                </p>
                <div className="mt-4">
                  <Lines
                    rows={[...costs].map(([category, row]) => ({
                      label:
                        row.count > 1 ? `${category} (${row.count})` : category,
                      value: money(row.amount),
                    }))}
                  />
                </div>
                <p className="o-hint mt-4">
                  {suggested > 0 &&
                    `We’ll suggest ${money(suggested)} each on the next step. `}
                  Nothing is charged yet, and your bookings stay yours until you
                  pay for the group.
                </p>
              </>
            )}
          </SectionCard>
        </aside>

        <div className="k-acts lg:col-start-1">
          <Button
            disabled={pending}
            isLoading={saving === "next"}
            onClick={() => void submit("next")}
          >
            Carry on
          </Button>
          <Button variant="ghost" onClick={() => navigate("/trips")}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
};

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
  <ul className="o-list border-t border-(--line)">
    {plans.map((plan) => {
      const on = selected.includes(plan.id);
      const poll = on && polls.includes(plan.id);
      const late = on && !fits(plan);
      return (
        <li
          key={plan.id}
          className="flex flex-wrap items-center gap-x-4 gap-y-3 px-6 py-4"
        >
          <label className="flex min-w-0 flex-1 basis-64 cursor-pointer items-center gap-4">
            <input
              type="checkbox"
              checked={on}
              onChange={() => onSelect(plan.id)}
              className="o-tick"
            />
            <span className="min-w-0">
              <b
                className={cn(
                  "block font-semibold",
                  !on && "font-normal text-(--soft)",
                )}
              >
                {plan.title}
              </b>
              <span className="block text-[15px] text-(--soft)">
                {plan.time ? timeLabel(plan.time) : "All day"}
                {plan.pricePerPerson > 0 &&
                  `, ${money(plan.pricePerPerson)} each`}
              </span>
              {late && (
                <span className="block text-[15px] text-(--warn)">
                  It’s after the last day, so it won’t come
                </span>
              )}
              {on && (poll || plan.bookingNote) && (
                <span className="block text-[15px] text-(--soft)">
                  {poll
                    ? "People will vote, with this as the first option"
                    : plain(plan.bookingNote ?? "")}
                </span>
              )}
            </span>
          </label>
          {on && (
            <span className="flex flex-wrap items-center gap-3 max-sm:pl-10">
              {plan.booked && (
                <Badge tone="success">{plain(plan.bookingLabel)}</Badge>
              )}
              <button
                type="button"
                aria-pressed={poll}
                onClick={() => onPoll(plan.id)}
                className="k-pill whitespace-nowrap"
              >
                Let people vote
                <span className="sr-only"> on {plan.title}</span>
              </button>
            </span>
          )}
        </li>
      );
    })}
  </ul>
);

const Dates = ({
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
  <div className="grid grid-cols-1 gap-3">
    {changing ? (
      <>
        <div className="grid gap-x-3 gap-y-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <Field label="First day" error={error}>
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
          <Field label="Last day">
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
        <p className="o-hint">
          {preview.startDate
            ? "Each plan stays on the same day of the trip."
            : "Your plans don’t have dates yet, so choose some for the group."}
        </p>
      </>
    ) : (
      <div className="flex items-start justify-between gap-3">
        <p>
          <span className="o-label block">When</span>
          <span className="mt-1 block text-(--soft)">
            {formatDateRange(startDate, endDate)}
            {preview.destination && `, ${preview.destination}`}
          </span>
        </p>
        <button type="button" onClick={onChange} className={textLinkClass}>
          Change<span className="sr-only"> the dates</span>
        </button>
      </div>
    )}
    {outside > 0 && (
      <p className="text-[15px] text-(--warn)">
        {outside === 1
          ? "1 plan is after the last day, so it won’t come."
          : `${outside} plans are after the last day, so they won’t come.`}
      </p>
    )}
  </div>
);
