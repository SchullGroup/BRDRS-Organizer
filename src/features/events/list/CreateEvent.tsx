import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Btn, Lines, Loading, Outcome, Steps } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { useKeepTyped } from "@/hooks/useKeepTyped";
import { CURRENCY_NAMES } from "@/lib/format";
import { showMistake } from "@/lib/showMistake";
import { api } from "@/services/api/client";
import { clock, useTitle, when } from "../lib";
import { useSaving } from "../live/saving";
import { PHOTOS } from "../media";
import { check, type Bad, type Known } from "../parts/check";
import {
  AgeFields,
  BasicsFields,
  LineupFields,
  WhenFields,
  WhereFields,
} from "../parts/fields";
import { AGES } from "../places";
import type { Ev } from "../types";
import {
  badHost,
  createEvent,
  fetchCompanies,
  NEW,
  type Company,
  type Host,
} from "./actions";
import { HostFields } from "./Company";
import "../events.css";

const STEPS = [
  { name: "The basics", title: "What are you putting on?", intro: "" },
  { name: "Dates and venue", title: "When and where?", intro: "" },
  {
    name: "Line-up",
    title: "Who’s on?",
    intro:
      "Add the names you’re sure of. The first one goes biggest on your page. You can skip this and add them later.",
  },
  { name: "Age rules", title: "Who can come?", intro: "" },
  {
    name: "Review",
    title: "Look right?",
    intro:
      "This saves as a draft. Only you and your team can see it until you publish.",
  },
];

const EMPTY: Known = {
  name: "",
  kind: "Party",
  blurb: "",
  cover: PHOTOS.dj,
  start: null,
  end: null,
  city: "",
  venue: "",
  address: "",
  at: [8, -20],
  world: "detty",
  currency: "NGN",
  age: "18",
  ageNote: "",
  people: [],
  mas: false,
};

/** Fills in as you answer, so the event feels real before it exists. */
function Poster({ v }: { v: Known }) {
  const e = { ...v, id: "" } as Ev;
  return (
    <aside className="ev-poster" aria-label="Preview of your event">
      <img key={v.cover} src={v.cover} alt="" />
      <div>
        <p className="k-hot">
          {v.start ? `${when(e)}, ${clock(v.start.slice(11))}` : "Date to come"}
        </p>
        <h2>{v.name.trim() || "Your event"}</h2>
        {v.blurb && <p>{v.blurb}</p>}
        {v.people.length > 0 && (
          <ul>
            {v.people.map((p, i) => (
              <li key={p.id} data-big={i === 0 ? "" : undefined}>
                {p.name}
              </li>
            ))}
          </ul>
        )}
        <p className="foot">
          <span>
            {v.venue || "Venue to come"}
            {v.city && `, ${v.city}`}
          </span>
          <span>{v.age === "all" ? "All ages" : `${v.age}+`}</span>
        </p>
      </div>
    </aside>
  );
}

export function CreateEvent() {
  useTitle("New event");
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const at = Math.min(
    STEPS.length,
    Math.max(1, Number(params.get("step")) || 1),
  );
  const [v, setV] = useState<Known>(EMPTY);
  const [bad, setBad] = useState<Bad>({});
  const [made, setMade] = useState<string | null>(null);
  const [companies, setCompanies] = useState<Company[] | null>(
    LIVE ? null : [],
  );
  const [lost, setLost] = useState(false);
  const [host, setHost] = useState<Host>({ id: NEW, name: "", country: "" });
  const [hostTried, setHostTried] = useState(false);
  const { busy, error, run } = useSaving();
  const load = useCallback(() => {
    fetchCompanies().then(
      (found) => {
        const all = found.filter((c) => c.status !== "declined");
        setLost(false);
        setCompanies(all);
        // Only somebody with several has to say which.
        if (all.length)
          setHost((h) => ({ ...h, id: all.length > 1 ? "" : all[0].id }));
      },
      () => setLost(true),
    );
  }, []);
  useEffect(() => {
    if (LIVE) load();
  }, [load]);
  const noHost = LIVE ? badHost(host) : {};
  const { ask, letGo } = useKeepTyped(
    !made && (JSON.stringify(v) !== JSON.stringify(EMPTY) || !!host.name),
  );
  const set = (change: Partial<Known>) => {
    setV((old) => ({ ...old, ...change }));
    setBad({});
  };
  const step = STEPS[at - 1];
  const goTo = (n: number) => {
    setParams({ step: String(n) });
    document.querySelector("main")?.scrollIntoView();
  };
  const next = () => {
    if (at === 1) setHostTried(true);
    const wrong =
      at === 1
        ? { ...check(v, "basics"), ...noHost }
        : at === 2
          ? { ...check(v, "when"), ...check(v, "where") }
          : {};
    setBad(wrong);
    showMistake();
    if (!Object.keys(wrong).length) goTo(at + 1);
  };
  const save = async () => {
    let company = companies?.find((c) => c.id === host.id);
    if (LIVE && !company) {
      company = await api.post<Company>("/organiser/companies", {
        name: host.name.trim(),
        country: host.country,
      });
      // It's theirs now, so trying again doesn't add it twice.
      setCompanies([...(companies ?? []), company]);
      setHost({ ...host, id: company.id });
    }
    const { id, missed } = await createEvent(v, company);
    if (missed.length)
      toast(`We couldn’t add ${missed.join(", ")}. Try again in Line-up`);
    return id;
  };
  const finishLater = async () => {
    const wrong = { ...check(v, "basics"), ...noHost };
    setHostTried(true);
    setBad(wrong);
    showMistake();
    if (Object.keys(wrong).length) return at === 1 ? undefined : goTo(1);
    if (!(await run(save, "Draft saved"))) return;
    letGo();
    go("/events?tab=drafts");
  };
  const create = () => {
    setHostTried(true);
    const wrong = {
      ...noHost,
      ...check(v, "basics"),
      ...check(v, "when"),
      ...check(v, "where"),
    };
    setBad(wrong);
    showMistake();
    if (wrong.name || Object.keys(noHost).length) return goTo(1);
    if (Object.keys(wrong).length) return goTo(2);
    void run(async () => setMade(await save()));
  };

  if (lost)
    return (
      <Outcome
        mood="oops"
        title="We couldn’t open this"
        actions={<Btn onClick={load}>Try again</Btn>}
      >
        Check your connection, then try again.
      </Outcome>
    );
  if (!companies) return <Loading>Getting things ready</Loading>;

  if (made)
    return (
      <Outcome
        mood="happy"
        title={`${v.name.trim()} is a draft`}
        actions={
          <>
            <Btn to={eventPath(made, "tickets?new=1")}>
              Add your first ticket
            </Btn>
            <Btn kind="soft" to={eventPath(made, "page")}>
              Design the page
            </Btn>
            <Btn kind="soft" to={eventPath(made)}>
              Go to event home
            </Btn>
          </>
        }
      >
        Nobody can see it yet. Set up tickets, make the page yours, then publish
        when you’re ready.
      </Outcome>
    );

  return (
    <div className="ev-make">
      {ask}
      <div className="ev-gap">
        <Steps now={at} names={STEPS.map((s) => s.name)} />
        <header>
          <h1 className="k-h1">{step.title}</h1>
          {step.intro && <p className="k-intro">{step.intro}</p>}
        </header>
        <div className="k-form gap-5!">
          {at === 1 && LIVE && (
            <HostFields
              all={companies}
              v={host}
              set={(change) => setHost({ ...host, ...change })}
              bad={hostTried ? noHost : {}}
            />
          )}
          {at === 1 && <BasicsFields v={v} set={set} bad={bad} />}
          {at === 2 && (
            <>
              <WhenFields v={v} set={set} bad={bad} />
              <WhereFields v={v} set={set} bad={bad} />
            </>
          )}
          {at === 3 && <LineupFields v={v} set={set} />}
          {at === 4 && <AgeFields v={v} set={set} />}
          {at === 5 && (
            <Lines
              rows={[
                ...(LIVE
                  ? [
                      {
                        label: "Run by",
                        value:
                          companies.find((c) => c.id === host.id)?.name ??
                          (host.name || (
                            <button
                              type="button"
                              className="k-link"
                              onClick={() => goTo(1)}
                            >
                              Say who
                            </button>
                          )),
                      },
                    ]
                  : []),
                {
                  label: "Name",
                  value: v.name || (
                    <button
                      type="button"
                      className="k-link"
                      onClick={() => goTo(1)}
                    >
                      Add a name
                    </button>
                  ),
                },
                { label: "Kind", value: v.kind },
                {
                  label: "Dates",
                  value: v.start ? (
                    when({ ...v, id: "" } as Ev)
                  ) : (
                    <button
                      type="button"
                      className="k-link"
                      onClick={() => goTo(2)}
                    >
                      Choose dates
                    </button>
                  ),
                },
                {
                  label: "Venue",
                  value: v.venue ? (
                    `${v.venue}, ${v.city}`
                  ) : (
                    <button
                      type="button"
                      className="k-link"
                      onClick={() => goTo(2)}
                    >
                      Add the venue
                    </button>
                  ),
                },
                ...(LIVE && v.city
                  ? [{ label: "Prices in", value: CURRENCY_NAMES[v.currency] }]
                  : []),
                {
                  label: "Line-up",
                  value: v.people.map((p) => p.name).join(", ") || "Add later",
                },
                {
                  label: "Age",
                  value: AGES.find((a) => a.id === v.age)?.title,
                },
              ]}
            />
          )}
        </div>
        <FormAlert message={error} />
        <div className="k-acts">
          {at < STEPS.length ? (
            <Btn onClick={next}>
              {at === 3 && !v.people.length ? "Skip for now" : "Continue"}
            </Btn>
          ) : (
            <Btn busy={busy} onClick={create}>
              Create draft
            </Btn>
          )}
          {at > 1 && (
            <Btn kind="soft" onClick={() => goTo(at - 1)}>
              Back
            </Btn>
          )}
          <Btn
            kind="ghost"
            className="sm:ml-auto"
            busy={busy}
            onClick={finishLater}
          >
            Save and finish later
          </Btn>
        </div>
      </div>
      <Poster v={v} />
    </div>
  );
}
