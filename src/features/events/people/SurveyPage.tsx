import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { BarList } from "@/kit/charts";
import {
  Btn,
  Card,
  Empty,
  Field,
  Notice,
  Page,
  Pills,
  Stats,
  Tabs,
  Toggle,
} from "@/kit/kit";
import { toast } from "@/kit/toast";
import { downloadCsv, downloadCsvText } from "@/lib/csv";
import { api } from "@/services/api/client";
import { many, newId, num, pct, useShow, useTitle } from "../lib";
import { may } from "../live/may";
import { tap, useSaving } from "../live/saving";
import { SortList } from "../parts/SortList";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import { findEvent } from "../store";
import type { Question, Survey } from "../types";
import { allAnswers, saveSurvey } from "./tell";

const KIND = [
  { id: "stars", name: "Score out of 5" },
  { id: "choice", name: "Choose one" },
  { id: "text", name: "Their own words" },
] as const;
const AFTER = [
  { id: "2h", name: "2 hours after" },
  { id: "1d", name: "The next day" },
  { id: "3d", name: "3 days after" },
] as const;

function Builder() {
  const e = useEv();
  const [s, setS] = useState(e.survey);
  const [open, setOpen] = useState<string | null>(null);
  const { busy, error, run } = useSaving();
  const edits = may(e, "page");
  const put = (change: Partial<Survey>) => setS({ ...s, ...change });
  const q = (id: string, change: Partial<Question>) =>
    put({
      questions: s.questions.map((x) =>
        x.id === id ? { ...x, ...change } : x,
      ),
    });
  const text = ({ on, after, questions }: Survey) =>
    JSON.stringify([
      on,
      after,
      questions.map((x) => [x.id, x.kind, x.ask, x.options]),
    ]);
  const dirty = text(s) !== text(e.survey);
  const wrong = s.questions.find(
    (x) =>
      !x.ask.trim() ||
      (x.kind === "choice" && x.options.filter((o) => o.trim()).length < 2),
  );
  const save = async () => {
    if (wrong) {
      setOpen(wrong.id);
      return toast(
        wrong.ask.trim()
          ? "Add at least two answers to choose from"
          : "Finish the empty question first",
      );
    }
    const next = {
      ...s,
      questions: s.questions.map((x) => ({
        ...x,
        options:
          LIVE && x.kind !== "choice" ? [] : x.options.filter((o) => o.trim()),
      })),
    };
    const saved = await run(
      () => saveSurvey(e, next),
      s.on
        ? `Saved. It goes out ${AFTER.find((a) => a.id === s.after)?.name.toLowerCase()}`
        : "Saved",
    );
    // The way it was kept, with spaces and empty answers gone.
    if (saved) setS(findEvent(e.id)?.survey ?? next);
  };
  const add = () => {
    const id = newId();
    put({
      questions: [
        ...s.questions,
        { id, kind: "choice", ask: "", options: ["", ""] },
      ],
    });
    setOpen(id);
  };
  return (
    <fieldset disabled={!edits} className="ev-two min-w-0">
      <div className="ev-gap">
        <SortList
          label="Questions, in order"
          items={s.questions}
          keyOf={(x) => x.id}
          nameOf={(x) => x.ask || "New question"}
          onOrder={(questions) => put({ questions })}
          still={!edits}
        >
          {(x) => (
            <div className={edits ? "ev-q" : "ev-q pl-4"}>
              <button
                type="button"
                className="ask"
                aria-expanded={open === x.id}
                onClick={() => setOpen(open === x.id ? null : x.id)}
              >
                <b>{x.ask || "New question"}</b>
                <small>{KIND.find((k) => k.id === x.kind)?.name}</small>
              </button>
              {edits && (
                <button
                  type="button"
                  className="k-x"
                  aria-label={`Remove ${x.ask || "this question"}`}
                  onClick={() =>
                    put({ questions: s.questions.filter((o) => o.id !== x.id) })
                  }
                >
                  <X aria-hidden />
                </button>
              )}
              {open === x.id && (
                <div className="edit ev-form">
                  <Field
                    label="Question"
                    value={x.ask}
                    maxLength={200}
                    onChange={(v) => q(x.id, { ask: v.target.value })}
                    autoFocus
                  />
                  <Pills
                    label="Kind of answer"
                    value={x.kind}
                    onPick={(kind) =>
                      q(x.id, {
                        kind,
                        options:
                          kind === "choice" && !x.options.length
                            ? ["", ""]
                            : x.options,
                      })
                    }
                    items={KIND}
                  />
                  {x.kind === "choice" &&
                    x.options.map((o, i) => (
                      <div key={i} className="ev-addline one">
                        <Field
                          label={`Answer ${i + 1}`}
                          value={o}
                          maxLength={100}
                          onChange={(v) =>
                            q(x.id, {
                              options: x.options.map((a, at) =>
                                at === i ? v.target.value : a,
                              ),
                            })
                          }
                        />
                        {x.options.length > 2 && (
                          <button
                            type="button"
                            className="k-x"
                            aria-label={`Remove answer ${i + 1}`}
                            onClick={() =>
                              q(x.id, {
                                options: x.options.filter((_, at) => at !== i),
                              })
                            }
                          >
                            <X aria-hidden />
                          </button>
                        )}
                      </div>
                    ))}
                  {x.kind === "choice" && x.options.length < 6 && (
                    <Btn
                      small
                      kind="soft"
                      className="justify-self-start"
                      onClick={() => q(x.id, { options: [...x.options, ""] })}
                    >
                      Add an answer
                    </Btn>
                  )}
                </div>
              )}
            </div>
          )}
        </SortList>
        <div className="k-acts" hidden={!edits}>
          <Btn kind="soft" onClick={add} disabled={s.questions.length >= 20}>
            <Plus aria-hidden />
            Add a question
          </Btn>
          {s.questions.length > 5 && (
            <span className="k-soft self-center">
              Short surveys get more answers.
            </span>
          )}
        </div>
      </div>
      <Card title="Sending it">
        <div className="grid gap-5">
          <Toggle
            title="Send the survey"
            note={`By email and push, to everyone ${LIVE ? "with a ticket" : "who came in"}`}
            on={s.on}
            onChange={(on) => put({ on })}
            disabled={!edits}
          />
          {s.on && (
            <Pills
              label="When"
              value={s.after}
              onPick={(after) => put({ after })}
              items={AFTER}
            />
          )}
          <p className="k-soft leading-relaxed">
            You see answers added up, never who gave them.
          </p>
          {edits && (
            <Btn onClick={save} disabled={!dirty} busy={busy}>
              {dirty ? "Save survey" : "Saved"}
            </Btn>
          )}
          <FormAlert message={error} />
        </div>
      </Card>
    </fieldset>
  );
}

function Results() {
  const e = useEv();
  const [all, setAll] = useState<Survey["answers"]>();
  // The event itself only comes with the first 200 comments.
  const more = LIVE && (e.survey.answers?.notes.length ?? 0) >= 200;
  useEffect(() => {
    let here = true;
    if (more)
      allAnswers(e).then(
        (found) => here && setAll(found),
        () => {},
      );
    return () => {
      here = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when there are more to read
  }, [e.id, more]);
  const a = all ?? e.survey.answers;
  if (!a)
    return (
      <Empty title="No answers yet" mood="asleep">
        Results show here as people reply, once your event is over.
      </Empty>
    );
  const stars = e.survey.questions.find((q) => q.kind === "stars");
  const tally = stars ? (a.tally[stars.id] ?? []) : [];
  const total = tally.reduce((n, v) => n + v, 0);
  const mean = total
    ? tally.reduce((n, v, i) => n + v * (5 - i), 0) / total
    : 0;
  /** Real comments come with the question's words, and the samples with its id. */
  const said = (q: Question) =>
    a.notes.filter((n) => n.question === q.id || n.question === q.ask);
  const save = () =>
    tap(async () => {
      if (LIVE)
        return downloadCsvText(
          `${e.slug}-survey.csv`,
          await api.getText(`/organiser/events/${e.id}/survey.csv`),
        );
      downloadCsv(`${e.id}-survey.csv`, [
        ["Question", "Answer", "Count"],
        ...e.survey.questions.flatMap((q) =>
          q.kind === "text"
            ? said(q).map((n) => [q.ask, n.text, 1])
            : (a.tally[q.id] ?? []).map((v, i) => [
                q.ask,
                q.kind === "stars" ? `${5 - i} out of 5` : q.options[i],
                v,
              ]),
        ),
      ]);
    }, "Results exported");
  return (
    <>
      <Stats
        label="Survey results"
        items={[
          {
            label: "Replied",
            value: num(a.replies),
            note: a.sent
              ? `${pct(a.replies, a.sent)}% of ${num(a.sent)} asked`
              : undefined,
          },
          ...(stars
            ? [
                {
                  label: "Average score",
                  value: mean.toFixed(1),
                  note: "out of 5",
                },
              ]
            : []),
        ]}
      />
      <div className="ev-answers">
        {e.survey.questions.map((q) => (
          <section key={q.id}>
            <h2 className="k-h2">{q.ask}</h2>
            {q.kind === "text" ? (
              <ul className="ev-quotes">
                {said(q).map((n, i) => (
                  <li key={i}>{n.text}</li>
                ))}
              </ul>
            ) : (
              <BarList
                label={q.ask}
                items={(a.tally[q.id] ?? []).map((v, i) => ({
                  name: q.kind === "stars" ? `${5 - i} out of 5` : q.options[i],
                  value: v,
                  note: `${pct(
                    v,
                    (a.tally[q.id] ?? []).reduce((x, y) => x + y, 0),
                  )}%`,
                }))}
              />
            )}
          </section>
        ))}
      </div>
      <Btn kind="soft" className="justify-self-start" onClick={save}>
        Export results
      </Btn>
    </>
  );
}

export function SurveyPage() {
  const e = useEv();
  useTitle(`Survey, ${e.name}`);
  const noAnswers = useShow() === "empty";
  const done = !!e.survey.answers && !noAnswers;
  const { tab, pick } = useTab(
    done
      ? (["results", "questions"] as const)
      : (["questions", "results"] as const),
  );
  return (
    <Page
      title="Survey"
      intro={
        done
          ? undefined
          : `Ask people how it went. ${many(e.survey.questions.length, "question")} ready to go.`
      }
    >
      <Tabs
        label="Survey"
        value={tab}
        onPick={pick}
        items={[
          { id: "questions", name: "Questions" },
          { id: "results", name: "Results" },
        ]}
      />
      {tab === "results" ? (
        noAnswers ? (
          <Empty title="No answers yet" mood="asleep">
            Results show here as people reply, once your event is over.
          </Empty>
        ) : (
          <Results />
        )
      ) : done ? (
        <>
          <Notice title="This survey has gone out">
            Changing it now won’t change what people already answered.
          </Notice>
          <Builder />
        </>
      ) : (
        <Builder />
      )}
    </Page>
  );
}
