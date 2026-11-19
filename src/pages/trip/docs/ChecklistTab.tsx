import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ListChecks, X } from "lucide-react";
import { Select } from "@/components/form/Select";
import { inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { firstName, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { ChecklistItem, Trip } from "@/types/trip";

const KINDS = [
  { value: "everyone", label: "Everyone packs" },
  { value: "shared", label: "One person brings" },
] as const;

const NO_ONE = "";

export const ChecklistTab = ({ trip }: { trip: Trip }) => {
  const [params] = useSearchParams();
  const query = (params.get("q") ?? "").trim().toLowerCase();
  const items = trip.checklist.filter(
    (i) => !query || i.text.toLowerCase().includes(query),
  );
  const everyone = items.filter((i) => i.kind === "everyone");
  const shared = items.filter((i) => i.kind === "shared");

  return (
    <>
      <AddItemForm trip={trip} />
      {trip.checklist.length === 0 ? (
        <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <ListChecks className="size-5" />
          </span>
          <h2 className="mt-4 font-semibold text-slate-900">
            No checklist yet
          </h2>
          <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
            Add what everyone should pack, and shared things one person brings
            for the group. Members tick items off in the app.
          </p>
        </section>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-slate-200 py-14 text-center text-sm text-slate-500">
          No items match “{params.get("q")?.trim()}”
        </p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          <EveryoneList trip={trip} items={everyone} />
          <SharedList trip={trip} items={shared} />
        </div>
      )}
    </>
  );
};

const AddItemForm = ({ trip }: { trip: Trip }) => {
  const { addChecklistItem } = useTrips();
  const [text, setText] = useState("");
  const [kind, setKind] = useState<ChecklistItem["kind"]>("everyone");
  const [error, setError] = useState("");

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const value = text.trim();
        if (!value) return setError("Write what to pack");
        if (
          trip.checklist.some(
            (i) => i.text.toLowerCase() === value.toLowerCase(),
          )
        ) {
          return setError("That's already on the list");
        }
        addChecklistItem(trip.id, { text: value, kind });
        setText("");
        setError("");
      }}
      className="flex flex-col gap-1.5 rounded-xl border border-slate-200 p-4"
    >
      <label htmlFor="checklist-new" className="text-sm text-slate-700">
        Add to the checklist
      </label>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <input
          id="checklist-new"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "checklist-new-error" : undefined}
          placeholder="Sunscreen"
          maxLength={60}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
          }}
          className={cn(inputClass, "md:flex-1")}
        />
        <SegmentedTabs
          label="Who packs it"
          options={KINDS}
          value={kind}
          onChange={setKind}
        />
        <Button type="submit" className="h-11">
          Add item
        </Button>
      </div>
      {error && (
        <p
          id="checklist-new-error"
          role="alert"
          className="text-xs text-red-600"
        >
          {error}
        </p>
      )}
    </form>
  );
};

const RemoveButton = ({ trip, item }: { trip: Trip; item: ChecklistItem }) => {
  const { removeChecklistItem } = useTrips();
  return (
    <button
      type="button"
      onClick={() => removeChecklistItem(trip.id, item.id)}
      className="shrink-0 cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <X className="size-4" />
      <span className="sr-only">Remove {item.text}</span>
    </button>
  );
};

const EveryoneList = ({
  trip,
  items,
}: {
  trip: Trip;
  items: ChecklistItem[];
}) => {
  const going = trip.members.filter((m) => m.rsvp === "going");
  return (
    <SectionCard
      title="Everyone packs"
      action={
        <span className="text-sm text-slate-500">
          Ticked off by each person
        </span>
      }
    >
      {items.length ? (
        <ul className="divide-y divide-slate-200">
          {items.map((item) => {
            const packed = item.packedBy.filter((id) =>
              going.some((m) => m.id === id),
            ).length;
            return (
              <li
                key={item.id}
                className="flex items-center gap-3 py-3 first:pt-1 last:pb-1"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] text-slate-900">{item.text}</p>
                  <ProgressBar
                    value={going.length ? packed / going.length : 0}
                    tone={packed === going.length ? "green" : "blue"}
                    label={`${item.text}: packed`}
                    className="mt-2 h-1.5 max-w-60"
                  />
                </div>
                <span className="shrink-0 text-sm tabular-nums text-slate-500">
                  {packed} of {going.length} packed
                </span>
                <RemoveButton trip={trip} item={item} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-2 text-sm text-slate-500">Nothing here yet.</p>
      )}
    </SectionCard>
  );
};

const SharedList = ({
  trip,
  items,
}: {
  trip: Trip;
  items: ChecklistItem[];
}) => {
  const { updateChecklistItem } = useTrips();
  const going = trip.members.filter((m) => m.rsvp === "going");
  const done = items.filter((i) => i.done).length;
  return (
    <SectionCard
      title="Shared items"
      action={
        <span className="text-sm text-slate-500">
          {items.length
            ? `${done} of ${plural(items.length, "item")} packed`
            : ""}
        </span>
      }
    >
      {items.length ? (
        <ul className="divide-y divide-slate-200">
          {items.map((item) => {
            const id = `shared-${item.id}`;
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-3 py-3 first:pt-1 last:pb-1"
              >
                <input
                  id={id}
                  type="checkbox"
                  checked={!!item.done}
                  disabled={!item.assigneeId}
                  title={
                    item.assigneeId
                      ? undefined
                      : "Choose who's bringing it first"
                  }
                  onChange={() =>
                    updateChecklistItem(trip.id, item.id, { done: !item.done })
                  }
                  className="size-4.5 shrink-0 cursor-pointer accent-blue-500 disabled:cursor-not-allowed"
                />
                <label
                  htmlFor={id}
                  className={cn(
                    "min-w-0 flex-1 text-[15px]",
                    item.done
                      ? "text-slate-500 line-through"
                      : "text-slate-900",
                  )}
                >
                  {item.text}
                </label>
                <div className="w-40 shrink-0">
                  <Select
                    aria-label={`Who's bringing ${item.text}`}
                    value={item.assigneeId ?? NO_ONE}
                    onChange={(e) =>
                      updateChecklistItem(trip.id, item.id, {
                        assigneeId: e.target.value || undefined,
                        done: e.target.value ? item.done : false,
                      })
                    }
                    className={cn(
                      "h-8 text-sm",
                      !item.assigneeId && "text-amber-700",
                    )}
                  >
                    <option value={NO_ONE}>No one yet</option>
                    {going.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.isYou ? "You" : firstName(m.name)}
                      </option>
                    ))}
                  </Select>
                </div>
                <RemoveButton trip={trip} item={item} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-2 text-sm text-slate-500">Nothing here yet.</p>
      )}
    </SectionCard>
  );
};
