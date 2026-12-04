import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ListChecks, Loader2, X } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import { firstName } from "@/lib/format";
import {
  EVERYONE,
  checklistSchema,
  type ChecklistFormValues,
} from "@/lib/schemas/logistics";
import { cn } from "@/lib/utils";
import type { ChecklistPatch } from "@/services/logistics";
import { useTrips } from "@/stores/trips-context";
import type { ChecklistItem, Trip } from "@/types/trip";

const NO_ONE = "";

export const ChecklistTab = ({ trip }: { trip: Trip }) => (
  <>
    <AddItemForm trip={trip} />
    {trip.checklist.length ? <Checklist trip={trip} /> : <NoChecklist />}
  </>
);

const NoChecklist = () => (
  <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-16 text-center">
    <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
      <ListChecks className="size-5" />
    </span>
    <h2 className="mt-4 font-semibold text-slate-900">No checklist yet</h2>
    <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
      Add what the group needs and who's bringing it. Members tick things off in
      the app.
    </p>
  </section>
);

/** Who can bring something: everyone going, and whoever has it already. */
const AssigneeOptions = ({
  trip,
  assigneeId,
  everyone = false,
}: {
  trip: Trip;
  assigneeId?: string;
  /** Offer "Everyone", for each person to tick off themselves. */
  everyone?: boolean;
}) => (
  <>
    <option value={NO_ONE}>Anyone</option>
    {everyone && <option value={EVERYONE}>Everyone packs one</option>}
    {trip.members
      .filter((m) => m.rsvp === "going" || m.id === assigneeId)
      .map((m) => (
        <option key={m.id} value={m.id}>
          {m.isYou ? "You" : firstName(m.name)}
        </option>
      ))}
  </>
);

const AddItemForm = ({ trip }: { trip: Trip }) => {
  const { addChecklistItem } = useTrips();
  const { pending, error, run } = useAction();
  const { values, errors, setValue, setValues, validate } =
    useZodForm<ChecklistFormValues>({ text: "", assigneeId: NO_ONE });

  const submit = async () => {
    const data = validate(checklistSchema(trip));
    if (!data) return;
    const done = await run(
      () => addChecklistItem(trip.id, data),
      "We couldn't add that. Try again.",
    );
    if (done) setValues({ text: "", assigneeId: NO_ONE });
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) void submit();
      }}
      className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4"
    >
      <FormAlert message={error} />
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <Field
          label="Add to the checklist"
          error={errors.text}
          className="md:flex-1"
        >
          {(control) => (
            <input
              {...control}
              data-field="text"
              placeholder="Sunscreen"
              maxLength={60}
              readOnly={pending}
              value={values.text}
              onChange={(e) => setValue("text", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Who's bringing it" className="md:w-48">
          {(control) => (
            <Select
              {...control}
              disabled={pending}
              value={values.assigneeId}
              onChange={(e) => setValue("assigneeId", e.target.value)}
            >
              <AssigneeOptions trip={trip} everyone />
            </Select>
          )}
        </Field>
        <Button type="submit" isLoading={pending} className="h-11 md:mt-6.5">
          Add item
        </Button>
      </div>
    </form>
  );
};

const Checklist = ({ trip }: { trip: Trip }) => {
  const { updateChecklistItem, removeChecklistItem } = useTrips();
  const { error, run } = useAction();
  const [params] = useSearchParams();
  const rawQuery = (params.get("q") ?? "").trim();
  const query = rawQuery.toLowerCase();
  const items = trip.checklist.filter((i) =>
    i.text.toLowerCase().includes(query),
  );
  const total = trip.checklist.length;
  const done = trip.checklist.filter((i) => i.done).length;
  const everyoneItems = trip.checklist.some((i) => i.everyone);

  const update = (item: ChecklistItem, patch: ChecklistPatch) =>
    void run(
      () => updateChecklistItem(trip.id, item, patch),
      `We couldn't change ${item.text}. Try again.`,
    );
  const remove = (item: ChecklistItem) =>
    run(
      () => removeChecklistItem(trip.id, item.id),
      `We couldn't remove ${item.text}. Try again.`,
    );

  return (
    <SectionCard
      title="Checklist"
      action={
        <span className="text-sm tabular-nums text-slate-500">
          {done} of {total} done
        </span>
      }
    >
      <ProgressBar
        value={done / total}
        tone={done === total ? "green" : "blue"}
        label="Checklist done"
        className="h-1.5"
      />
      {error && (
        <div className="mt-4">
          <FormAlert message={error} />
        </div>
      )}
      {everyoneItems && (
        <p className="mt-3 text-xs text-slate-500">
          Items everyone packs are done once everyone coming has ticked them.
          Your tick is for you alone.
        </p>
      )}
      {items.length ? (
        <ul className="mt-2 divide-y divide-slate-200">
          {items.map((item) => (
            <ChecklistRow
              key={item.id}
              trip={trip}
              item={item}
              onUpdate={(patch) => update(item, patch)}
              onRemove={() => remove(item)}
            />
          ))}
        </ul>
      ) : (
        <p className="py-10 text-center text-sm text-slate-500">
          No items match “{rawQuery}”
        </p>
      )}
    </SectionCard>
  );
};

const ChecklistRow = ({
  trip,
  item,
  onUpdate,
  onRemove,
}: {
  trip: Trip;
  item: ChecklistItem;
  onUpdate: (patch: ChecklistPatch) => void;
  onRemove: () => Promise<unknown>;
}) => {
  const [removing, setRemoving] = useState(false);
  const id = `checklist-${item.id}`;
  const { everyone } = item;
  // On an "everyone" item, the box is your own tick.
  const ticked = everyone ? everyone.doneByMe : item.done;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3 last:pb-1">
      <input
        id={id}
        type="checkbox"
        checked={ticked}
        disabled={removing}
        onChange={() => onUpdate({ done: !ticked })}
        className="size-4.5 shrink-0 cursor-pointer accent-blue-500"
      />
      <label
        htmlFor={id}
        className={cn(
          "min-w-0 flex-1 cursor-pointer wrap-anywhere text-[15px]",
          item.done ? "text-slate-500 line-through" : "text-slate-900",
        )}
      >
        {item.text}
        {everyone && <span className="sr-only">, yours</span>}
      </label>
      {everyone ? (
        <span
          title={
            everyone.doneBy.length
              ? `Packed: ${everyone.doneBy.map((m) => firstName(m.name)).join(", ")}`
              : undefined
          }
          className="w-28 shrink-0 text-sm tabular-nums text-slate-500 sm:w-40"
        >
          {everyone.doneBy.length} of {everyone.outOf} packed
        </span>
      ) : (
        <div className="w-28 shrink-0 sm:w-40">
          <Select
            aria-label={`Who's bringing ${item.text}`}
            value={item.assigneeId ?? NO_ONE}
            disabled={removing}
            onChange={(e) =>
              onUpdate({ assigneeId: e.target.value || undefined })
            }
            className="h-8 text-sm"
          >
            <AssigneeOptions trip={trip} assigneeId={item.assigneeId} />
          </Select>
        </div>
      )}
      <button
        type="button"
        disabled={removing}
        onClick={async () => {
          setRemoving(true);
          await onRemove();
          setRemoving(false);
        }}
        className="shrink-0 cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default"
      >
        {removing ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : (
          <X aria-hidden className="size-4" />
        )}
        <span className="sr-only">Remove {item.text}</span>
      </button>
    </li>
  );
};
