import { useState } from "react";
import { Btn, TextArea } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { useSaving } from "../live/saving";
import { addNote, type Note } from "./actions";

const time = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** What the team wrote about an order or a guest. `at` is its address, and `again` fetches it with the new note in. */
export function Notes({
  notes,
  at,
  again,
}: {
  notes: Note[];
  at: string;
  again: () => void;
}) {
  const [text, setText] = useState("");
  const { busy, error, run } = useSaving();
  const add = async () => {
    if (!(await run(() => addNote(at, text.trim()), "Note added"))) return;
    setText("");
    again();
  };
  return (
    <div className="k-form gap-4!">
      <TextArea
        label="Notes"
        rows={2}
        maxLength={1000}
        value={text}
        onChange={(x) => setText(x.target.value)}
        hint="Only your team sees these"
      />
      {text.trim() && (
        <Btn
          small
          kind="soft"
          className="justify-self-start"
          busy={busy}
          onClick={add}
        >
          Add note
        </Btn>
      )}
      <FormAlert message={error} />
      {notes.length > 0 && (
        <ul className="grid gap-3">
          {notes.map((n) => (
            <li key={n.id} className="leading-relaxed">
              <p className="whitespace-pre-line wrap-anywhere">{n.text}</p>
              <small className="k-soft">
                {n.by}, {time(n.at)}
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
