import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useOutletContext, useParams, useSearchParams } from "react-router-dom";
import { CameraOff, CircleAlert } from "lucide-react";
import { Mascot } from "@/kit/Mascot";
import { KitLink } from "@/kit/link";
import { Btn, Loading, Outcome, RowLink, Sheet } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import { useAuth } from "@/stores/auth-context";
import { many, useTitle } from "../lib";
import { mayOpen } from "../live/may";
import { doorDay, isOver } from "../stats";
import type { Ev } from "../types";
import { reader, useCamera, type Trouble } from "./camera";
import { liveDoor, stampOf, type LiveDoor, type Row } from "./liveDoor";
import {
  asPhone,
  asTeam,
  doorApi,
  heldFor,
  hold,
  letGo,
  toSpot,
  type Held,
  type Pass,
} from "./pass";
import { moment, rightNow } from "./pins";
import { ScanScreen } from "./ScanScreen";
import { allowed, type Spot } from "./spots";
import { Viewfinder } from "./Viewfinder";
import "./door.css";

const CAMERA: Record<Trouble, { title: string; text: string }> = {
  blocked: {
    title: "The camera is blocked",
    text: "Open your browser’s settings for this page and allow the camera. You can type codes until then.",
  },
  busy: {
    title: "Something else is using the camera",
    text: "Close any other app or tab that has the camera open. You can type codes until then.",
  },
  none: {
    title: "We can’t find a camera",
    text: "You can type codes or find people by name instead.",
  },
};

/** For the event's own team, who are signed in, or for a phone that has a pass. */
export function LiveScanner() {
  const { eventId = "" } = useParams();
  const e = useOutletContext<Ev | undefined>();
  // Read once: it's let go when the door closes, and there's still something to say then.
  const [held] = useState(() => heldFor(eventId));
  return e ? (
    <TeamScanner key={e.id} e={e} />
  ) : (
    held && <PassScanner first={held} />
  );
}

function TeamScanner({ e }: { e: Ev }) {
  const { user } = useAuth();
  const [spots, setSpots] = useState(() => allowed(e));
  const [door] = useState(() =>
    liveDoor({
      ask: asTeam(e.id),
      who: `${e.id}/${user?.id}`,
      now: () => rightNow(e.timezone),
      next: doorDay(e),
    }),
  );
  useEffect(() => {
    asTeam(e.id)<Pass["spots"]>("GET", "/places").then(
      (all) => setSpots(all.map(toSpot)),
      // The event's own gates and sessions will do.
      () => {},
    );
  }, [e.id]);
  return (
    <DoorOpen
      door={door}
      name={e.name}
      host={e.host}
      spots={spots}
      home={mayOpen(e, "check-in") ? eventPath(e.id, "check-in") : "/events"}
      team
      finished={isOver(e)}
      cancelled={e.status === "cancelled"}
    />
  );
}

function PassScanner({ first }: { first: Held }) {
  const [pass, setPass] = useState(first);
  const { event, session, until, kind } = pass;
  const now = useCallback(() => rightNow(event.timezone), [event.timezone]);
  /** What they may scan and until when can change while they're here. */
  const again = useCallback(
    () =>
      asPhone(session)<Pass>("GET", "/me").then((fresh) => {
        const was = heldFor(event.id)?.spot.id;
        const next = { ...first, ...fresh };
        hold(next);
        setPass(next);
        if (was && was !== next.spot.id)
          toast(`You’re scanning at ${next.spot.name} now`);
      }),
    [session, first, event.id],
  );
  const [door] = useState(() =>
    liveDoor({
      ask: asPhone(session),
      who: first.phone,
      now,
      next: event.day ?? now().slice(0, 10),
      moved: () => void again().catch(() => {}),
    }),
  );
  useEffect(() => {
    // Being refused shows up on its own, with the next scan or the next look at what other phones did.
    const look = () => void again().catch(() => {});
    look();
    const t = setInterval(look, 60_000);
    return () => clearInterval(t);
  }, [again]);
  useEffect(() => {
    const t = setInterval(() => {
      if (until > now() || door.read().ended) return;
      // It may have been given longer. If there's no signal to ask, it ends when it said it would.
      again().catch(() => door.end("OVER", until));
    }, 5000);
    return () => clearInterval(t);
  }, [until, now, door, again]);
  const { ended, waiting } = useDoorSnap(door);
  useEffect(() => {
    if (ended && (!waiting.length || ended.lost)) letGo(event.id);
  }, [ended, waiting.length, event.id]);
  // Cancelling an event turns off everyone on its door, so it's worth asking which of the two it was.
  const over = !!ended;
  const [state, setState] = useState(event.state);
  useEffect(() => {
    if (over)
      doorApi.event(event.id).then(
        (e) => setState(e.state),
        () => {},
      );
  }, [over, event.id]);
  const spots = useMemo(() => pass.spots.map(toSpot), [pass.spots]);
  return (
    <DoorOpen
      door={door}
      name={event.name}
      host={event.host}
      spots={spots}
      first={pass.spot.id}
      home={eventPath(event.id, "pin")}
      pin={kind === "pin"}
      event={event.id}
      cancelled={state === "cancelled"}
    />
  );
}

const useDoorSnap = (door: LiveDoor) =>
  useSyncExternalStore(door.watch, door.read);

function DoorOpen({
  door,
  name,
  host,
  spots,
  first,
  home,
  team,
  pin,
  event,
  finished,
  cancelled = false,
}: {
  door: LiveDoor;
  name: string;
  host: string;
  spots: Spot[];
  first?: string;
  home: string;
  team?: boolean;
  pin?: boolean;
  event?: string;
  finished?: boolean;
  cancelled?: boolean;
}) {
  useTitle(`Door, ${name}`);
  const snap = useDoorSnap(door);
  const { list, link, waiting, wrong, last } = snap;
  // The team's own scanner is never turned off, so the page has to notice that the event is over.
  const ended = snap.ended ?? (finished ? { code: "OVER", lost: 0 } : null);
  const [params] = useSearchParams();
  // Where they chose to be, until the organiser puts them somewhere else.
  const [pick, setPick] = useState({ at: params.get("gate") ?? first, first });
  const at = pick.first === first ? pick.at : first;
  const spot = spots.find((x) => x.id === at) ?? spots[0];
  const [looking, setLooking] = useState(false);
  const cam = useCamera(!!list && !ended);
  const [read] = useState(reader);
  const find = useFind(door, spot);
  useEffect(() => {
    void door.start();
    return () => door.stop(!!team);
  }, [door, team]);
  const shown = useRef(0);
  useEffect(() => {
    if (snap.result) shown.current = performance.now();
  }, [snap.result]);
  const fresh = () => performance.now() - shown.current < 600;

  const tickets = list?.tickets;
  const day = spot && door.dayAt(spot);
  const practice = spot && door.practice(spot);
  const [count, total] = useMemo(() => {
    if (!tickets || !spot || !day) return [0, 0];
    const due = [...tickets.values()].filter(
      (t) =>
        t.state === "valid" && (spot.kind !== "gate" || t.days.includes(day)),
    );
    return [due.filter((t) => stampOf(t, spot.id, day)).length, due.length];
  }, [tickets, spot, day]);

  if (ended)
    return (
      <Ended
        {...ended}
        cancelled={cancelled || ended.code === "CANCELLED"}
        host={host}
        left={waiting.length}
        home={team ? home : undefined}
        pin={pin}
        event={event}
      />
    );
  if (!list)
    return link === "offline" ? (
      <Outcome
        mood="oops"
        title="We need a little signal first"
        actions={<Btn onClick={() => void door.start()}>Try again</Btn>}
      >
        Once this phone has the guest list, it works without signal. Stand
        somewhere with a connection and we’ll keep trying.
      </Outcome>
    ) : (
      <Loading>Getting the guest list</Loading>
    );
  if (!tickets?.size || !spot)
    return (
      <main className="dr">
        <div className="dr-note">
          <Mascot mood="asleep" size={170} />
          <h1>{spot ? "No tickets to scan yet" : "There’s no gate yet"}</h1>
          <p>
            {spot
              ? "Come back once people have bought. The scanner opens by itself with the list ready."
              : "Add a gate on the Check-in page, then come back."}
          </p>
          <KitLink className="dr-big" to={home}>
            {team ? "Back to check-in" : "Back"}
          </KitLink>
        </div>
      </main>
    );
  return (
    <>
      <ScanScreen
        event={name}
        home={home}
        spots={spots}
        spot={spot}
        onSpot={(id) => {
          setPick({ at: id, first });
          door.forget();
        }}
        d={{
          day,
          practice,
          link,
          waiting: waiting.length,
          count: practice
            ? Object.keys(snap.tried).filter((k) =>
                k.startsWith(spot.kind === "gate" ? "gates " : `${spot.id} `),
              ).length
            : count,
          total,
          result: snap.result,
          last: last && (last.name ?? "last scan"),
          undo: () => void door.undo(),
          clear: door.clear,
          fresh,
        }}
        start="camera"
        camera={
          <Viewfinder
            stream={cam.stream}
            read={read}
            onCode={(code) => void door.scan(code, spot)}
          />
        }
        blocked={
          cam.trouble && (
            <div className="dr-note">
              <CameraOff aria-hidden className="big" />
              <h1>{CAMERA[cam.trouble].title}</h1>
              <p>{CAMERA[cam.trouble].text}</p>
              <button type="button" className="dr-big soft" onClick={cam.again}>
                Try the camera again
              </button>
            </div>
          )
        }
        torch={cam.flip && { on: cam.light, flip: () => void cam.flip?.() }}
        type={{
          label: "The code on their ticket",
          before: "",
          from: 10,
          length: 16,
          hint: "7K4QPM2XRA",
          onCode: (code) => void door.scan(code, spot),
        }}
        find={find}
        bar={
          wrong.length > 0 &&
          link !== "syncing" && (
            <button
              type="button"
              className="dr-link"
              data-link="offline"
              onClick={() => setLooking(true)}
            >
              <CircleAlert aria-hidden />
              {many(wrong.length, "saved scan")} didn’t count. See who
            </button>
          )
        }
      />
      <Sheet
        open={looking}
        onClose={() => {
          setLooking(false);
          door.sawWrong();
        }}
        title="These didn’t count"
      >
        <p className="k-soft mb-3 leading-relaxed">
          You let them in without signal. When it came back, we found their
          ticket shouldn’t have worked.{" "}
          {team
            ? "It’s on the Check-in page too."
            : `${host} can see this too.`}
        </p>
        <div className="-mx-3">
          {wrong.map((w) => (
            <RowLink key={w.id} title={w.name ?? "No name yet"} note={w.why} />
          ))}
        </div>
      </Sheet>
    </>
  );
}

/** Waits for a pause in the typing before it asks. */
function useFind(door: LiveDoor, spot?: Spot) {
  const [q, setQ] = useState("");
  const [got, setGot] = useState<{ q: string; rows: Row[] } | null>(null);
  const words = q.trim();
  useEffect(() => {
    if (words.length < 2) return;
    let gone = false;
    const t = setTimeout(
      () =>
        void door
          .find(words)
          .then((rows) => !gone && setGot({ q: words, rows })),
      250,
    );
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [door, words]);
  const day = spot ? door.dayAt(spot) : "";
  const found =
    spot && got?.q === words
      ? got.rows
          .map((t) => ({
            key: t.hash,
            name: t.name ?? "No name yet",
            note: t.tier ?? "",
            isIn: !!stampOf(t, spot.id, day),
            no:
              t.state === "refunded"
                ? "Refunded"
                : t.days.includes(day)
                  ? undefined
                  : "Another day",
          }))
          // People still outside come first: they're the ones being looked for.
          .sort((a, b) => Number(!!a.no || a.isIn) - Number(!!b.no || b.isIn))
      : null;
  return {
    q,
    onQ: setQ,
    label: "Name, email or order",
    found: words.length > 1 ? found : [],
    onPick: (hash: string) => spot && void door.scan(hash, spot),
    none:
      door.read().link === "offline"
        ? `No one called “${words}”. Without signal you can only look for names, not emails.`
        : `Nobody found for “${words}”. Check the spelling, or ask for the email they paid with.`,
  };
}

/** Turned off, run out or taken off the door while this phone was scanning. */
function Ended({
  code,
  until,
  lost,
  left,
  host,
  home,
  pin,
  event,
  cancelled,
}: {
  code: string | null;
  until?: string;
  lost: number;
  left: number;
  host: string;
  /** Only for the team. Door staff have nowhere else to go. */
  home?: string;
  pin?: boolean;
  event?: string;
  cancelled: boolean;
}) {
  const over = code === "PIN_OVER" || code === "OVER";
  const saved = lost
    ? `${many(lost, "scan")} saved without signal couldn’t be sent. Tell ${host}, because those people still show as not here.`
    : left
      ? `Keep this page open. ${many(left, "saved scan")} will go as soon as there’s signal.`
      : "Everyone you let in stays checked in.";
  return (
    <main className="dr">
      <div className="dr-note">
        <Mascot mood="waiting" size={170} />
        <h1>
          {cancelled
            ? "This event was cancelled"
            : pin
              ? over
                ? "This PIN has run out"
                : "This PIN has stopped working"
              : over
                ? home
                  ? "This event has finished"
                  : "Your time on the door is up"
                : home
                  ? "You’re not on this event any more"
                  : "This phone is off the door"}
        </h1>
        <p>
          {over && until && !cancelled && `It stopped at ${moment(until)}. `}
          {saved}{" "}
          {!lost &&
            !cancelled &&
            (home
              ? !over && "Ask the event’s owner if you still need to scan."
              : pin
                ? `Ask ${host} if you still need to scan.`
                : `Opening your link on another phone does this too. If you still need to scan, open the link again or ask ${host}.`)}
        </p>
        {pin && event && !left && !cancelled && (
          <KitLink className="dr-big" to={eventPath(event, "pin")}>
            Type another PIN
          </KitLink>
        )}
        {home && (
          <KitLink className="dr-big" to={over ? home : "/events"}>
            {over && home !== "/events" ? "Back to check-in" : "All events"}
          </KitLink>
        )}
      </div>
    </main>
  );
}
