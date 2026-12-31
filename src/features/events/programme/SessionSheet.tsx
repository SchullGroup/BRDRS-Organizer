import { useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import {
  Btn,
  Confirm,
  Field,
  Notice,
  Pills,
  Select,
  Sheet,
  TextArea,
} from "@/kit/kit";
import { showMistake } from "@/lib/showMistake";
import { day as dayName, eventDays } from "../lib";
import { may } from "../live/may";
import { useSaving } from "../live/saving";
import { useEv } from "../parts/useEv";
import type { Session } from "../types";
import { deleteSession, saveSession } from "./actions";
import { backwards, clashes, endOf, hhmm, mins, startOf } from "./times";

export function SessionSheet({
  session,
  isNew,
  onClose,
}: {
  session: Session;
  isNew: boolean;
  onClose: () => void;
}) {
  const e = useEv();
  const [s, setS] = useState(session);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useSaving();
  const edits = may(e, "page");
  const put = (change: Partial<Session>) => setS({ ...s, ...change });
  const bad = {
    title: !s.title.trim() ? "Give it a title" : undefined,
    end:
      !s.start || !s.end
        ? "Set a start and an end"
        : backwards(e, s)
          ? "This is before it starts"
          : undefined,
  };
  const crash = bad.end ? [] : clashes(e, s);
  const days = eventDays(e);
  const save = async () => {
    setTried(true);
    showMistake();
    if (bad.title || bad.end) return;
    const next = { ...s, title: s.title.trim(), about: s.about.trim() };
    const moves =
      s.day !== session.day ||
      s.start !== session.start ||
      s.room !== session.room;
    const told = !LIVE || (e.page.live && moves);
    const saved = await run(
      () => saveSession(e, { was: isNew ? null : session, to: next }),
      isNew
        ? "Added to the programme"
        : told
          ? "Saved. Anyone who starred it has been told"
          : "Saved",
    );
    if (saved) onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={isNew ? "New session" : edits ? "Edit session" : session.title}
      actions={
        edits && (
          <>
            <Btn busy={busy} onClick={save}>
              {isNew ? "Add to programme" : "Save"}
            </Btn>
            {!isNew && (
              <Btn kind="ghost" onClick={() => setAsking(true)}>
                Delete
              </Btn>
            )}
          </>
        )
      }
    >
      <fieldset disabled={!edits} className="k-form ev-form min-w-0 gap-5!">
        <Field
          label="Title"
          value={s.title}
          onChange={(x) => put({ title: x.target.value })}
          error={tried ? bad.title : undefined}
          maxLength={120}
        />
        <TextArea
          label="About"
          value={s.about}
          onChange={(x) => put({ about: x.target.value })}
          maxLength={2000}
        />
        {days.length > 1 && (
          <Pills
            label="Day"
            value={s.day}
            onPick={(day) => put({ day })}
            items={days.map((d) => ({ id: d, name: dayName(d) }))}
          />
        )}
        <div className="k-two items-start">
          <Field
            label="Starts"
            type="time"
            step={300}
            value={s.start}
            onChange={(x) =>
              put({
                start: x.target.value,
                end:
                  x.target.value && !bad.end
                    ? hhmm(mins(x.target.value) + endOf(e, s) - startOf(e, s))
                    : s.end,
              })
            }
          />
          <Field
            label="Ends"
            type="time"
            step={300}
            value={s.end}
            onChange={(x) => put({ end: x.target.value })}
            error={bad.end}
          />
        </div>
        <Select
          label="Where"
          value={s.room}
          onChange={(x) => put({ room: x.target.value })}
        >
          {[...new Set([...e.rooms, s.room])].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
        {e.people.length > 0 && (
          <div className="grid gap-3">
            <span className="k-legend">Who’s in it</span>
            <Pills
              label="Who’s in it"
              value={s.people}
              onPick={(id) =>
                put({
                  people: s.people.includes(id)
                    ? s.people.filter((p) => p !== id)
                    : [...s.people, id],
                })
              }
              items={e.people
                .filter((p) => p.state !== "declined")
                .map((p) => ({ id: p.id, name: p.name }))}
            />
          </div>
        )}
        {crash.length > 0 && (
          <Notice tone="warn" title="Two things at once">
            {crash.join(". ")}. You can still save it.
          </Notice>
        )}
        <FormAlert message={error} />
      </fieldset>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={`Delete ${s.title}?`}
        action="Delete session"
        danger
        busy={busy}
        onConfirm={async () => {
          if (await run(() => deleteSession(e, s.id), "Session deleted"))
            onClose();
          else setAsking(false);
        }}
      >
        It comes off your event page. Anyone who starred it gets a message.
      </Confirm>
    </Sheet>
  );
}
