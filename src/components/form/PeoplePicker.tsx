import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/utils";

interface Person {
  id: string;
  name: string;
  isYou?: boolean;
}

/** People to tick, with room at the end of each row for an amount or a note. */
export function PeoplePicker<P extends Person>({
  people,
  picked,
  onChange,
  field,
  label,
  note,
  end,
  locked,
  className,
}: {
  people: P[];
  picked: string[];
  onChange: (ids: string[]) => void;
  /** The form field to focus when it has an error. */
  field?: string;
  label: string;
  note?: (person: P) => ReactNode;
  end?: (person: P, picked: boolean) => ReactNode;
  /** Can't be ticked or unticked. */
  locked?: (person: P) => boolean;
  className?: string;
}) {
  return (
    <ul
      aria-label={label}
      data-field={field}
      tabIndex={-1}
      className={cn(
        "o-list relative max-h-80 overflow-y-auto rounded-(--r) bg-(--raise) focus:outline-none",
        className,
      )}
    >
      {people.map((person) => {
        const on = picked.includes(person.id);
        return (
          <li key={person.id} className="flex items-center gap-2 pr-4">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 py-3 pl-4 has-disabled:cursor-not-allowed">
              <input
                type="checkbox"
                className="o-tick"
                checked={on}
                disabled={locked?.(person)}
                onChange={() =>
                  onChange(
                    on
                      ? picked.filter((id) => id !== person.id)
                      : [...picked, person.id],
                  )
                }
              />
              <Avatar name={person.name} />
              <span className="min-w-0">
                <b className="block truncate font-semibold">
                  {person.name}
                  {person.isYou && " (you)"}
                </b>
                {note && (
                  <small className="block text-[14px] text-(--soft)">
                    {note(person)}
                  </small>
                )}
              </span>
            </label>
            {end?.(person, on)}
          </li>
        );
      })}
    </ul>
  );
}
