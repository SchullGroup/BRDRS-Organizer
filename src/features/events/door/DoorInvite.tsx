import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BatteryCharging, CloudOff, ScanLine, Search } from "lucide-react";
import { Btn, Confirm, Outcome } from "@/kit/kit";
import { eventPath } from "@/config/navigation";
import { clock, day, TODAY, useShow, useTitle, whereabouts } from "../lib";
import { useEv } from "../parts/useEv";
import { doorDay } from "../stats";
import { edit } from "../store";
import { spotName } from "./spots";
import "./door.css";

/** What door staff see when they open the link in their text. */
export function DoorInvite() {
  const e = useEv();
  useTitle(`Work the door at ${e.name}`);
  const show = useShow();
  // TODO(backend): the link carries a token that says who this is for.
  const asked = useSearchParams()[0].get("for");
  const [handId] = useState(
    () =>
      (
        e.door.find((d) => d.id === asked) ??
        e.door.find((d) => d.state === "invited") ??
        e.door.find((d) => d.state !== "removed")
      )?.id,
  );
  const hand = e.door.find((d) => d.id === handId);
  const [step, setStep] = useState(
    show === "ready" ||
      show === "declined" ||
      show === "expired" ||
      show === "removed"
      ? show
      : asked && hand?.state === "removed"
        ? "removed"
        : asked && (hand?.state === "ready" || hand?.state === "scanning")
          ? "ready"
          : "invite",
  );
  const [asking, setAsking] = useState(false);
  const answer = (yes: boolean) => {
    if (hand)
      edit(e.id, (x) => ({
        door: x.door.map((d) =>
          d.id === hand.id
            ? { ...d, state: yes ? ("ready" as const) : ("removed" as const) }
            : d,
        ),
      }));
    setAsking(false);
    setStep(yes ? "ready" : "declined");
  };
  const at = hand?.gate ?? e.gates[0];
  const gate = spotName(e, at);
  if (step === "expired")
    return (
      <main>
        <Outcome mood="waiting" title="This link has run out">
          Ask {e.host} to send the invite again. It only takes them a moment.
        </Outcome>
      </main>
    );
  if (step === "removed")
    return (
      <main>
        <Outcome mood="oops" title="You’re not on this door any more">
          {e.host} changed the door team for {e.name}. Check with them if you
          weren’t expecting this.
        </Outcome>
      </main>
    );
  if (step === "declined")
    return (
      <main>
        <Outcome mood="hello" title="Thanks for letting them know">
          We’ve told {e.host} you can’t make it. You can close this page.
        </Outcome>
      </main>
    );
  if (step === "ready")
    return (
      <main>
        <Outcome
          mood="happy"
          title="You’re on the door"
          actions={
            <Btn
              to={eventPath(
                e.id,
                `scan?gate=${encodeURIComponent(at)}${hand ? `&for=${hand.id}` : ""}`,
              )}
            >
              {doorDay(e) === TODAY ? "Open the scanner" : "Practise scanning"}
            </Btn>
          }
        >
          {gate}, {day(doorDay(e))}.{" "}
          {doorDay(e) === TODAY
            ? "Your scanner is ready. Open this same link if you need to get back to it."
            : "Open this same link on the night and the scanner is ready to go."}
        </Outcome>
      </main>
    );
  return (
    <main className="dr-invite">
      <img
        src={e.page.saved.cover}
        alt=""
        style={{ objectPosition: e.page.saved.focus }}
      />
      <div>
        <h1>Work the door at {e.name}?</h1>
        <p className="lead">
          {hand ? `Hi ${hand.name.split(" ")[0]}. ` : ""}
          {e.host} would like you on {gate}.
        </p>
        <dl>
          <div>
            <dt>When</dt>
            <dd>
              {day(doorDay(e))}
              {e.start && `, doors at ${clock(e.start.slice(11, 16))}`}
            </dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>{whereabouts(e)}</dd>
          </div>
        </dl>
        <ul>
          <li>
            <ScanLine aria-hidden />
            Your phone is the scanner. You’ll need to allow the camera.
          </li>
          <li>
            <CloudOff aria-hidden />
            It keeps working if the signal drops.
          </li>
          <li>
            <BatteryCharging aria-hidden />
            Bring a charger. Scanning uses a lot of battery.
          </li>
          <li>
            <Search aria-hidden />
            You can look people up by name if a code won’t scan.
          </li>
        </ul>
        <div className="acts">
          <button type="button" className="dr-big" onClick={() => answer(true)}>
            I’ll be there
          </button>
          <button
            type="button"
            className="dr-big soft"
            onClick={() => setAsking(true)}
          >
            I can’t make it
          </button>
        </div>
      </div>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title="Tell them you can’t make it?"
        action="Yes, tell them"
        onConfirm={() => answer(false)}
      >
        {e.host} will find someone else for {gate}.
      </Confirm>
    </main>
  );
}
