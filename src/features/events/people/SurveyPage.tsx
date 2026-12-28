import { useState } from "react";
import { Plus, X } from "lucide-react";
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
import { downloadCsv } from "@/lib/csv";
import { many, newId, num, pct, useShow, useTitle } from "../lib";
import { SortList } from "../parts/SortList";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import { edit } from "../store";
import type { Question, Survey } from "../types";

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
  const put = (change: Partial<Survey>) => setS({ ...s, ...change });
  const q = (id: string, change: Partial<Question>) =>
    put({
      questions: s.questions.map((x) =>
        x.id === id ? { ...x, ...change } : x,
      ),
    });
  const dirty = JSON.stringify(s) !== JSON.stringify(e.survey);
  const wrong = s.questions.find(
    (x) =>
      !x.ask.trim() ||
      (x.kind === "choice" && x.options.filter((o) => o.trim()).length < 2),
  );
  const save = () => {
    if (wrong) {
      setOpen(wrong.id);
      return toast(
        wrong.ask.trim()
          ? "Add at least two answers to choose from"
          : "Finish the empty question first",
      );
    }
    edit(e.id, {
      survey: {
        ...s,
        questions: s.questions.map((x) => ({
          ...x,
          options: x.options.filter((o) => o.trim()),
        })),
      },
    });
    toast(
      s.on
        ? `Saved. It goes out ${AFTER.find((a) => a.id === s.after)?.name.toLowerCase()}`
        : "Saved",
    );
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
    <div className="ev-two">
      <div className="ev-gap">
        <SortList
          label="Questions, in order"
          items={s.questions}
          keyOf={(x) => x.id}
          nameOf={(x) => x.ask || "New question"}
          onOrder={(questions) => put({ questions })}
        >
          {(x) => (
            <div className="ev-q">
              <button
                type="button"
                className="ask"
                aria-expanded={open === x.id}
                onClick={() => setOpen(open === x.id ? null : x.id)}
              >
                <b>{x.ask || "New question"}</b>
                <small>{KIND.find((k) => k.id === x.kind)?.name}</small>
              </button>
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
              {open === x.id && (
                <div className="edit ev-form">
                  <Field
                    label="Question"
                    value={x.ask}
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
        <div className="k-acts">
          <Btn kind="soft" onClick={add}>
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
            note="By email and push, to everyone who came in"
            on={s.on}
            onChange={(on) => put({ on })}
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
          <Btn onClick={save} disabled={!dirty}>
            {dirty ? "Save survey" : "Saved"}
          </Btn>
        </div>
      </Card>
    </div>
  );
}

function Results() {
  const e = useEv();
  const a = e.survey.answers;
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
  const save = () => {
    downloadCsv(`${e.id}-survey.csv`, [
      ["Question", "Answer", "Count"],
      ...e.survey.questions.flatMap((q) =>
        q.kind === "text"
          ? a.notes
              .filter((n) => n.question === q.id)
              .map((n) => [q.ask, n.text, 1])
          : (a.tally[q.id] ?? []).map((v, i) => [
              q.ask,
              q.kind === "stars" ? `${5 - i} out of 5` : q.options[i],
              v,
            ]),
      ),
    ]);
    toast("Results exported");
  };
  return (
    <>
      <Stats
        label="Survey results"
        items={[
          {
            label: "Replied",
            value: num(a.replies),
            note: `${pct(a.replies, a.sent)}% of ${num(a.sent)} asked`,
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
                {a.notes
                  .filter((n) => n.question === q.id)
                  .map((n, i) => (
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
            Changing it now won't change what people already answered.
          </Notice>
          <Builder />
        </>
      ) : (
        <Builder />
      )}
    </Page>
  );
}
