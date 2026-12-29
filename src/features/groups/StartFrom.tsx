import { useState } from "react";
import { tripPath } from "@/config/navigation";
import { Btn, Field, Outcome } from "@/kit/kit";
import { showMistake } from "@/lib/showMistake";
import { addDays, daysTo, span, today } from "./lib";

export interface Basics {
  name: string;
  start: string;
  /** Once it’s been made. */
  id?: string;
}
/** Name and first day: all a copy or a template needs before it becomes a trip. */
export function BasicsForm({
  name,
  start,
  nights,
  busy,
  action,
  onMake,
  onStart,
}: {
  name: string;
  start: string;
  nights: number;
  busy: boolean;
  action: string;
  onMake: (b: Basics) => void;
  onStart?: (start: string) => void;
}) {
  const [f, setF] = useState<Basics>({ name, start }),
    [tried, setTried] = useState(false);
  const bad = {
    name: !f.name.trim() ? "Give it a name." : undefined,
    start:
      !f.start || daysTo(f.start) < 1 ? "Pick a day after today." : undefined,
  };
  return (
    <form
      className="k-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        showMistake();
        if (!bad.name && !bad.start) onMake(f);
      }}
    >
      <Field
        label="Name of the new trip"
        value={f.name}
        maxLength={60}
        onChange={(e) => setF({ ...f, name: e.target.value })}
        error={tried ? bad.name : undefined}
      />
      <Field
        label="First day"
        type="date"
        min={addDays(today(), 1)}
        value={f.start}
        onChange={(e) => {
          setF({ ...f, start: e.target.value });
          onStart?.(e.target.value);
        }}
        error={tried ? bad.start : undefined}
        hint={
          f.start && !bad.start
            ? `${span(f.start, addDays(f.start, nights))}`
            : undefined
        }
      />
      <div>
        <Btn type="submit" busy={busy}>
          {action}
        </Btn>
      </div>
    </form>
  );
}
export const Made = ({
  b,
  nights,
  people,
  again,
}: {
  b: Basics;
  nights: number;
  people?: number;
  again: () => void;
}) => (
  <Outcome
    mood="travel"
    title={`${b.name} is ready`}
    actions={
      <>
        <Btn to={b.id ? tripPath(b.id) : "/trips"}>
          {b.id ? "Open the draft" : "Open my trips"}
        </Btn>
        <Btn kind="soft" onClick={again}>
          Make another
        </Btn>
      </>
    }
  >
    {span(b.start, addDays(b.start, nights))}. It’s a draft, so nobody has been
    told
    {people
      ? ` and the ${people} people you copied haven’t been asked yet`
      : ""}
    . Check the prices, then publish it to send the invitations.
  </Outcome>
);
