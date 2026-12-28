"use client";
import {
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { DOORS, PARTNER_DOORS, type DoorId, type PartnerDoor } from "./doors";
import { Mascot, type Mood } from "./Mascot";
import "./signin.css";

const HELP = "partners@brdrs.app";
const Photo = ({ door, play }: { door: DoorId; play?: boolean }) => {
  const { img, video } = DOORS[door];
  return (
    <span className="si-media" aria-hidden>
      <img src={img} alt="" />
      {video && play && (
        <video src={video} poster={img} autoPlay muted loop playsInline />
      )}
    </span>
  );
};

/**
 * Where partners choose what they're signing in to. The photos are the choice: pressing one goes straight on.
 * `hrefs` are real addresses; `onPick` can take over for doors inside the same app by returning true.
 */
export function SignInDoors({
  first,
  hrefs,
  onPick,
  joinHref,
  teamHref,
}: {
  first: PartnerDoor;
  hrefs: Record<PartnerDoor, string>;
  onPick?: (door: PartnerDoor) => boolean;
  joinHref: string;
  teamHref: string;
}) {
  const [open, setOpen] = useState<PartnerDoor>(first);
  const pick = (door: PartnerDoor) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    setOpen(door);
    if (onPick?.(door)) e.preventDefault();
  };
  return (
    <div className="si-choose">
      <header>
        <img src="/brand/brdrs.png" alt="BRDRS" className="si-logo" />
        <p>
          <span>New to BRDRS?</span>{" "}
          <a className="k-btn si-white" href={joinHref}>
            Become a partner
          </a>
        </p>
      </header>
      <main>
        <h1>What are you running today?</h1>
        <ul className="si-doors" data-open={PARTNER_DOORS.indexOf(open)}>
          {PARTNER_DOORS.map((id) => (
            <li key={id}>
              <a
                href={hrefs[id]}
                className="si-door"
                data-on={open === id ? "" : undefined}
                onClick={pick(id)}
                onMouseEnter={() => setOpen(id)}
                onFocus={() => setOpen(id)}
              >
                <Photo door={id} play={open === id} />
                <span className="si-words">
                  <strong>{DOORS[id].title}</strong>
                  <span>{DOORS[id].note}</span>
                </span>
                <span className="k-btn si-white si-go">Sign in</span>
              </a>
            </li>
          ))}
        </ul>
      </main>
      <footer>
        <a href={`mailto:${HELP}`}>Get help from {HELP}</a>
        <a href={teamHref}>I work at BRDRS</a>
      </footer>
    </div>
  );
}

/** The frame of every sign-in and password page: the door they came through on one side, the form on the other. */
export function SignInFrame({
  door,
  mood,
  aside,
  children,
}: {
  door: DoorId;
  /** Overrides Pim while something is happening, such as "oops" after a wrong password. */ mood?: Mood;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const [secret, setSecret] = useState(false);
  // Pim shuts his eyes while someone types a password.
  const watch = (e: FocusEvent) =>
    setSecret(
      e.target instanceof HTMLInputElement &&
        (e.target.type === "password" ||
          /password/i.test(e.target.autocomplete)),
    );
  return (
    <div className="si-frame">
      <aside>
        <Photo door={door} play />
        <img src="/brand/brdrs.png" alt="BRDRS" className="si-logo" />
        <p>{DOORS[door].line}</p>
      </aside>
      <div className="si-side">
        <main onFocus={watch} onBlur={() => setSecret(false)}>
          <div className="si-pim" data-secret={secret || undefined}>
            <Mascot mood={mood ?? (secret ? "asleep" : "hello")} size={132} />
          </div>
          {children}
        </main>
        {door !== "team" && (
          <footer>
            <a href={`mailto:${HELP}`}>Get help from {HELP}</a>
            {aside}
          </footer>
        )}
      </div>
    </div>
  );
}
