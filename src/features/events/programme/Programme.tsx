import { useState, type CSSProperties, type MouseEvent } from "react";
import { Plus, X } from "lucide-react";
import { FormAlert } from "@/components/ui/FormAlert";
import { Btn, Empty, Field, Notice, Page, Pills, Sheet } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import {
  clock,
  day as dayName,
  eventDays,
  many,
  useShow,
  useTitle,
} from "../lib";
import { may } from "../live/may";
import { useSaving } from "../live/saving";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import type { Session } from "../types";
import { renameRoom, setRooms } from "./actions";
import { SessionSheet } from "./SessionSheet";
import { clashes, endOf, hhmm, mins, startOf } from "./times";

/** Pixels for one minute on the timetable. */
const PX = 1.7;

function Rooms({ onClose }: { onClose: () => void }) {
  const e = useEv();
  const [name, setName] = useState("");
  const { busy, error, run } = useSaving();
  return (
    <Sheet
      open
      onClose={onClose}
      title="Rooms and stages"
      actions={<Btn onClick={onClose}>Done</Btn>}
    >
      <div className="k-form gap-4!">
        {e.rooms.map((r, i) => (
          <div key={r} className="ev-addline one">
            <Field
              label={`Room ${i + 1}`}
              defaultValue={r}
              maxLength={40}
              onBlur={(x) => {
                const to = x.target.value.trim();
                if (to && to !== r) void run(() => renameRoom(e, r, to));
                else x.target.value = r;
              }}
            />
            <button
              type="button"
              className="k-x"
              aria-label={`Remove ${r}`}
              disabled={busy || e.rooms.length === 1}
              onClick={() => {
                const busy = e.sessions.filter((s) => s.room === r).length;
                if (busy)
                  return toast(
                    `Move ${many(busy, "session")} out of ${r} first`,
                  );
                void run(() =>
                  setRooms(
                    e,
                    e.rooms.filter((x) => x !== r),
                  ),
                );
              }}
            >
              <X aria-hidden />
            </button>
          </div>
        ))}
        <form
          className="ev-addline one"
          onSubmit={async (x) => {
            x.preventDefault();
            const to = name.trim();
            if (!to || busy) return;
            if (e.rooms.some((r) => r.toLowerCase() === to.toLowerCase()))
              return toast(`You already have ${to}`);
            if (await run(() => setRooms(e, [...e.rooms, to]))) setName("");
          }}
        >
          <Field
            label="Add a room"
            value={name}
            onChange={(x) => setName(x.target.value)}
            maxLength={40}
            autoComplete="off"
          />
          <button type="submit" className="k-x" aria-label="Add room">
            <Plus aria-hidden />
          </button>
        </form>
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

export function Programme() {
  const e = useEv();
  useTitle(`Programme, ${e.name}`);
  const show = useShow();
  const edits = may(e, "page");
  const { adding, add, close } = useTab(["programme"] as const);
  const days = eventDays(e);
  const [day, setDay] = useState(days[0] ?? "");
  const [open, setOpen] = useState<Session | null>(null);
  const [rooming, setRooming] = useState(show === "rooms");
  const all = show === "empty" ? [] : e.sessions;
  const today = all
    .filter((s) => s.day === day)
    .sort((a, b) => startOf(e, a) - startOf(e, b));
  const doors =
    e.start && day === days[0] ? mins(e.start.slice(11, 16)) : 9 * 60;
  const fresh = (
    start = today.length ? endOf(e, today[today.length - 1]) : doors,
    room = e.rooms[0] ?? "",
  ): Session => ({
    id: "new",
    day,
    start: hhmm(start),
    end: hhmm(start + 45),
    title: "",
    about: "",
    room,
    people: [],
  });
  const sheet = (open || (adding && edits)) && (
    <SessionSheet
      key={open?.id ?? "new"}
      session={open ?? fresh()}
      isNew={!open || open.id === "new"}
      onClose={() => {
        setOpen(null);
        if (adding) close();
      }}
    />
  );

  if (!days.length)
    return (
      <Page title="Programme">
        <Empty
          title="Set your dates first"
          actions={
            <Btn to={eventPath(e.id, "details#when")}>Set the dates</Btn>
          }
        >
          Then you can lay out what happens, hour by hour.
        </Empty>
      </Page>
    );
  if (!all.length)
    return (
      <Page title="Programme">
        <Empty
          title="Nothing planned yet"
          actions={edits && <Btn onClick={add}>Add a session</Btn>}
        >
          Add each set, talk or meal with a time and a place. People can star
          what they want and get a reminder.
        </Empty>
        {sheet}
      </Page>
    );

  const rooms = [...new Set([...e.rooms, ...today.map((s) => s.room)])];
  const from = today.length
    ? Math.floor(Math.min(...today.map((s) => startOf(e, s))) / 60) * 60
    : doors;
  const to = today.length
    ? Math.ceil(Math.max(...today.map((s) => endOf(e, s))) / 60) * 60
    : from + 240;
  const hours = Array.from(
    { length: (to - from) / 60 + 1 },
    (_, i) => from + i * 60,
  );
  const wide = (s: Session) => /every/i.test(s.room);
  const cols = rooms.filter((r) => !/every/i.test(r));
  const bad = today.filter((s) => clashes(e, s).length > 0);
  const names = (s: Session) =>
    s.people
      .map((p) => e.people.find((x) => x.id === p)?.name)
      .filter(Boolean)
      .join(", ");
  const place = (room: string) => (x: MouseEvent<HTMLElement>) => {
    if (!edits || x.target !== x.currentTarget) return;
    const at =
      from + (x.clientY - x.currentTarget.getBoundingClientRect().top) / PX;
    setOpen(fresh(Math.round(at / 15) * 15, room));
  };
  const block = (s: Session) => (
    <button
      key={s.id}
      type="button"
      className="ev-block"
      data-bad={bad.includes(s) ? "" : undefined}
      data-small={endOf(e, s) - startOf(e, s) < 45 ? "" : undefined}
      data-tiny={endOf(e, s) - startOf(e, s) < 25 ? "" : undefined}
      style={{
        top: (startOf(e, s) - from) * PX,
        height: (endOf(e, s) - startOf(e, s)) * PX - 4,
      }}
      onClick={() => setOpen(s)}
    >
      <b>{s.title}</b>
      <small>
        {clock(s.start)} to {clock(s.end)}
      </small>
      {names(s) && <small>{names(s)}</small>}
    </button>
  );

  return (
    <Page
      title="Programme"
      actions={
        edits && (
          <>
            <Btn kind="soft" onClick={() => setRooming(true)}>
              Rooms
            </Btn>
            <Btn onClick={add}>New session</Btn>
          </>
        )
      }
    >
      {days.length > 1 && (
        <Pills
          label="Day"
          value={day}
          onPick={setDay}
          items={days.map((d) => ({ id: d, name: dayName(d) }))}
        />
      )}
      {bad.length > 0 && (
        <Notice
          tone="warn"
          title={`${many(bad.length, "session")} ${bad.length === 1 ? "clashes" : "clash"} on ${dayName(day)}`}
        >
          Two things in one room, or one person in two places. Open the ones
          with an orange edge to sort it out.
        </Notice>
      )}
      {!today.length && (
        <p className="k-soft">
          Nothing on {dayName(day)} yet.
          {edits && " Tap a time to add something."}
        </p>
      )}
      <div
        className="ev-table"
        style={
          {
            "--n": cols.length,
            "--h": `${(to - from) * PX}px`,
          } as CSSProperties
        }
      >
        <div className="heads">
          <i />
          {cols.map((r) => (
            <b key={r}>{r || "No room yet"}</b>
          ))}
        </div>
        <div className="body">
          <div className="hours" aria-hidden>
            {hours.map((h) => (
              <span key={h} style={{ top: (h - from) * PX }}>
                {clock(hhmm(h))}
              </span>
            ))}
          </div>
          {hours.map((h) => (
            <hr key={h} aria-hidden style={{ top: (h - from) * PX }} />
          ))}
          {cols.map((r) => (
            <div
              key={r}
              className="col"
              onClick={place(r)}
              role="group"
              aria-label={r}
            >
              {today.filter((s) => s.room === r).map(block)}
            </div>
          ))}
          <div className="over">{today.filter(wide).map(block)}</div>
        </div>
      </div>
      <ul className="ev-agenda">
        {today.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => setOpen(s)}
              data-bad={bad.includes(s) ? "" : undefined}
            >
              <time>{clock(s.start)}</time>
              <span>
                <b>{s.title}</b>
                <small>
                  {s.room}
                  {names(s) && `, with ${names(s)}`}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {sheet}
      {rooming && <Rooms onClose={() => setRooming(false)} />}
    </Page>
  );
}
