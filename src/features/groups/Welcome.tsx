import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Btn, Field, PickOne, Steps } from "@/kit/kit";
import { Mascot } from "@/kit/Mascot";
import { firstName } from "@/lib/format";
import { useAuth } from "@/stores/auth-context";
import { showMistake } from "@/lib/showMistake";
import { TEMPLATES } from "./data";
import party from "./media/party.jpg";
import "./groups.css";

type Pay = "once" | "deposit" | "parts";
const KINDS = [
  ...TEMPLATES.map((t) => ({ id: t.id, title: t.name, note: t.people })),
  { id: "own", title: "Something else", note: "Start with a blank page" },
];
/** The photo turns to colour as the answers come in, the way a trip fills with payments. */
export function Welcome() {
  const { user } = useAuth(),
    [q, setQ] = useSearchParams(),
    step = Math.min(4, Math.max(0, Number(q.get("step")) || 0));
  const [kind, setKind] = useState<string | null>(
      step > 1 ? "carnival-crew" : null,
    ),
    [pay, setPay] = useState<Pay | null>(step > 2 ? "deposit" : null),
    [name, setName] = useState(user ? firstName(user.name) : ""),
    [tried, setTried] = useState(false);
  const to = (n: number) => {
    setTried(false);
    setQ(n ? { step: String(n) } : {});
  };
  const ok = [true, !!kind, !!pay, !!name.trim(), true][step],
    next = () => {
      setTried(true);
      showMistake();
      if (ok) to(step + 1);
    },
    t = TEMPLATES.find((x) => x.id === kind);
  return (
    <main className="groups-welcome" data-step={step}>
      <div className="side">
        <img className="brand-img" src="/brand/brdrs.png" alt="BRDRS" />
        <div className="talk" key={step}>
          {step > 0 && step < 4 && (
            <Steps now={step} names={["The trip", "The money", "You"]} />
          )}
          {step === 0 && (
            <>
              <h1 tabIndex={-1}>
                You bring the people. We’ll chase the money.
              </h1>
              <p>
                Plan a trip for your family, your friends or half your old
                school. Everyone sees the plan, pays their own share, and you
                never have to ask twice.
              </p>
              <div className="acts">
                <Btn onClick={next}>Set up my first trip</Btn>
                <Btn kind="soft" to="/trips">
                  Just look around
                </Btn>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <h1 tabIndex={-1}>What are you planning?</h1>
              <PickOne
                label="What are you planning?"
                value={kind}
                onPick={setKind}
                items={KINDS}
              />
            </>
          )}
          {step === 2 && (
            <>
              <h1 tabIndex={-1}>How should people pay?</h1>
              <PickOne<Pay>
                label="How should people pay?"
                value={pay}
                onPick={setPay}
                items={[
                  {
                    id: "deposit",
                    title: "A deposit, then the rest",
                    note: "Good when places need holding early",
                  },
                  {
                    id: "parts",
                    title: "In a few parts",
                    note: "Easier on everyone for a big trip",
                  },
                  {
                    id: "once",
                    title: "All at once",
                    note: "Best for a weekend",
                  },
                ]}
              />
              <p>
                We remind people before each date, so you don’t have to. You can
                change this for anyone later.
              </p>
            </>
          )}
          {step === 3 && (
            <>
              <h1 tabIndex={-1}>What do people call you?</h1>
              <Field
                label="Your name on invitations"
                value={name}
                maxLength={40}
                autoComplete="given-name"
                onChange={(e) => setName(e.target.value)}
                error={
                  tried && !name.trim()
                    ? "People need to know who’s asking."
                    : undefined
                }
              />
              <p className="bubble">
                <b>{name.trim() || "You"}:</b> We’re going away. You in?
              </p>
            </>
          )}
          {step === 4 && (
            <>
              <Mascot mood="happy" size={150} />
              <h1 tabIndex={-1}>
                You’re all set, {name.trim() || "organiser"}
              </h1>
              <p>
                {t
                  ? `${t.name} is ready with a plan, payment dates and a checklist. Change anything you like.`
                  : "You’ve got a blank page and everything you need to fill it."}{" "}
                Nobody is told until you say so.
              </p>
              <div className="acts">
                <Btn to={t ? `/templates/${t.id}` : "/trips/new"}>
                  Start the trip
                </Btn>
                <Btn kind="soft" to="/trips">
                  Do it later
                </Btn>
              </div>
            </>
          )}
          {step > 0 && step < 4 && (
            <>
              {tried && !ok && step < 3 && (
                <p role="alert" className="bad">
                  Pick one to carry on.
                </p>
              )}
              <div className="acts">
                <Btn onClick={next}>{step === 3 ? "Finish" : "Next"}</Btn>
                <Btn kind="ghost" onClick={() => to(step - 1)}>
                  Back
                </Btn>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="show" aria-hidden>
        <img src={party} alt="" />
        <div className="cols">
          {[1, 1, 0.66, 1, 0.33, 0].map((p, i) => (
            <span
              key={i}
              style={{
                ["--p" as string]:
                  step === 4 ? 1 : Math.min(1, p * (0.4 + step * 0.24)),
                ["--i" as string]: i,
              }}
            >
              <i>
                <img src={party} alt="" />
              </i>
            </span>
          ))}
        </div>
      </div>
    </main>
  );
}
