import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2, X } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import { firstName } from "@/components/format";
import {
  EVERYONE,
  checklistSchema,
  type ChecklistFormValues,
} from "@/lib/schemas/logistics";
import { Empty } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { cn } from "@/lib/utils";
import type { ChecklistPatch } from "@/services/logistics";
import { useTrips } from "@/stores/trips-context";
import type { ChecklistItem, Trip } from "@/types/trip";

const NO_ONE = "";

export const ChecklistTab = ({ trip }: { trip: Trip }) => (
  <div className="grid max-w-[62rem] gap-5">
    <AddItemForm trip={trip} />
    {trip.checklist.length ? (
      <Checklist trip={trip} />
    ) : (
      <section className="k-card">
        <Empty title="Nothing on the list yet">
          Add what the group needs and who’s bringing it. People tick things off
          in the app.
        </Empty>
      </section>
    )}
  </div>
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
    {everyone && <option value={EVERYONE}>Everyone brings one</option>}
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
      "We couldn’t add that. Try again.",
    );
    if (!done) return;
    setValues({ text: "", assigneeId: NO_ONE });
    toast(`${data.text} added`);
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) void submit();
      }}
      className="k-card grid gap-4"
    >
      <FormAlert message={error} />
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <Field
          label="What do you need?"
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
        <Field label="Who’s bringing it?" className="md:w-56">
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
        <Button
          type="submit"
          isLoading={pending}
          className="min-h-12.5 md:mt-7.5"
        >
          Add it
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
      `We couldn’t change ${item.text}. Try again.`,
    );
  const remove = async (item: ChecklistItem) => {
    const gone = await run(
      () => removeChecklistItem(trip.id, item.id),
      `We couldn’t remove ${item.text}. Try again.`,
    );
    if (gone) toast(`${item.text} is off the list`);
  };

  return (
    <SectionCard
      flush
      title={done === total ? "All packed" : `${total - done} still to sort`}
      action={
        <span className="tabular-nums text-(--soft)">
          {done} of {total} done
        </span>
      }
    >
      <div className="grid gap-4 px-6 pb-5">
        <ProgressBar
          value={done / total}
          tone={done === total ? "green" : "blue"}
          label="Checklist done"
        />
        {error && <FormAlert message={error} />}
        {everyoneItems && (
          <p className="o-hint">
            When everyone brings one, your tick is just for you. It’s done once
            they’ve all ticked it.
          </p>
        )}
      </div>
      {items.length ? (
        <ul className="o-list border-t border-(--line)">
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
        <p className="border-t border-(--line) px-6 py-5 text-(--soft)">
          Nothing matches “{rawQuery}”.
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
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-1 py-2.5 pr-3 pl-6 sm:flex-nowrap">
      <input
        id={id}
        type="checkbox"
        checked={ticked}
        disabled={removing}
        onChange={() => onUpdate({ done: !ticked })}
        className="o-tick"
      />
      <label
        htmlFor={id}
        className={cn(
          "min-w-0 flex-1 cursor-pointer py-1.5 font-semibold wrap-anywhere",
          item.done && "font-normal text-(--soft) line-through",
        )}
      >
        {item.text}
        {everyone && <span className="sr-only">, yours</span>}
      </label>
      {everyone ? (
        <span
          title={
            everyone.doneBy.length
              ? `Done: ${everyone.doneBy.map((m) => firstName(m.name)).join(", ")}`
              : undefined
          }
          className="shrink-0 text-right text-[15px] tabular-nums text-(--soft) max-sm:order-1 max-sm:w-full max-sm:pb-2 max-sm:pl-10 max-sm:text-left sm:w-44"
        >
          {everyone.doneBy.length} of {everyone.outOf} have theirs
        </span>
      ) : (
        <div className="shrink-0 max-sm:order-1 max-sm:w-full max-sm:pb-2 max-sm:pl-10 sm:w-44">
          <Select
            aria-label={`Who’s bringing ${item.text}`}
            value={item.assigneeId ?? NO_ONE}
            disabled={removing}
            onChange={(e) =>
              onUpdate({ assigneeId: e.target.value || undefined })
            }
            className="small"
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
        className="o-icon shrink-0"
      >
        {removing ? (
          <Loader2 aria-hidden className="animate-spin" />
        ) : (
          <X aria-hidden />
        )}
        <span className="sr-only">Remove {item.text}</span>
      </button>
    </li>
  );
};
