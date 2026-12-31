import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Btn, Card, Field, Pills, Toggle } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { toast } from "@/kit/toast";
import { day, newId, TODAY } from "../lib";
import { useSaving } from "../live/saving";
import { Head } from "../parts/bits";
import { SortList } from "../parts/SortList";
import { useEv } from "../parts/useEv";
import type { CheckoutQuestion } from "../types";
import { setCheckout } from "./actions";
import { PickTiers } from "./Codes";

const MOST = 10;

function Questions() {
  const e = useEv();
  const [list, setList] = useState(e.questions ?? []);
  // What the backend last gave us. When somebody else changes it and nothing here is half done, theirs is shown.
  const [was, setWas] = useState(e.questions ?? []);
  const [open, setOpen] = useState<string | null>(null);
  const { busy, error, run } = useSaving();
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  const now = e.questions ?? [];
  if (!same(now, was)) {
    if (same(list, was)) setList(now);
    setWas(now);
  }
  const put = (id: string, change: Partial<CheckoutQuestion>) =>
    setList(list.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const save = async () => {
    const wrong = list.find(
      (x) =>
        !x.ask.trim() ||
        (x.options.length > 0 && x.options.filter((o) => o.trim()).length < 2),
    );
    if (wrong) {
      setOpen(wrong.id);
      return toast(
        wrong.ask.trim()
          ? "Add at least two answers to choose from"
          : "Finish the empty question first",
      );
    }
    const questions = list.map((x) => ({
      ...x,
      ask: x.ask.trim(),
      hint: x.hint.trim(),
      options: x.options.map((o) => o.trim()).filter(Boolean),
    }));
    if (await run(() => setCheckout(e, { questions }), "Questions saved")) {
      setList(questions);
      setOpen(null);
    }
  };
  const add = () => {
    const id = newId();
    setList([
      ...list,
      { id, ask: "", hint: "", required: true, tiers: [], options: [] },
    ]);
    setOpen(id);
  };
  return (
    <>
      <Head
        title="Questions for the buyer"
        note="Asked once for each order, before they pay. Every question loses a few buyers, so only ask what you’ll use."
      />
      {list.length > 0 && (
        <SortList
          label="Questions, in order"
          items={list}
          keyOf={(x) => x.id}
          nameOf={(x) => x.ask || "New question"}
          onOrder={setList}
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
                <small>
                  {x.options.length ? "Choose one" : "Their own words"}
                  {x.required ? "" : ", can be skipped"}
                </small>
              </button>
              <button
                type="button"
                className="k-x"
                aria-label={`Remove ${x.ask || "this question"}`}
                onClick={() => setList(list.filter((o) => o.id !== x.id))}
              >
                <X aria-hidden />
              </button>
              {open === x.id && (
                <div className="edit ev-form">
                  <Field
                    label="Question"
                    value={x.ask}
                    maxLength={120}
                    onChange={(v) => put(x.id, { ask: v.target.value })}
                    placeholder="Do you eat meat?"
                    autoFocus
                  />
                  <Field
                    label="Help under it (optional)"
                    value={x.hint}
                    maxLength={200}
                    onChange={(v) => put(x.id, { hint: v.target.value })}
                  />
                  <Pills
                    label="Kind of answer"
                    value={x.options.length ? "choice" : "text"}
                    onPick={(kind) =>
                      put(x.id, {
                        options:
                          kind === "text"
                            ? []
                            : x.options.length
                              ? x.options
                              : ["", ""],
                      })
                    }
                    items={[
                      { id: "text", name: "Their own words" },
                      { id: "choice", name: "Choose one" },
                    ]}
                  />
                  {x.options.map((o, i) => (
                    <Field
                      key={i}
                      label={`Answer ${i + 1}`}
                      value={o}
                      maxLength={100}
                      onChange={(v) =>
                        put(x.id, {
                          options: x.options.map((y, j) =>
                            j === i ? v.target.value : y,
                          ),
                        })
                      }
                    />
                  ))}
                  {x.options.length > 0 && x.options.length < 20 && (
                    <Btn
                      small
                      kind="soft"
                      className="justify-self-start"
                      onClick={() => put(x.id, { options: [...x.options, ""] })}
                    >
                      Add an answer
                    </Btn>
                  )}
                  {e.tiers.length > 1 && (
                    <PickTiers
                      label="Who’s asked"
                      every="Everybody"
                      tiers={e.tiers}
                      value={x.tiers}
                      onPick={(tiers) => put(x.id, { tiers })}
                    />
                  )}
                  <Toggle
                    title="They have to answer"
                    on={x.required}
                    onChange={(required) => put(x.id, { required })}
                  />
                </div>
              )}
            </div>
          )}
        </SortList>
      )}
      <FormAlert message={error} />
      <div className="k-acts">
        {list.length < MOST && (
          <Btn kind="soft" onClick={add}>
            <Plus aria-hidden />
            Add a question
          </Btn>
        )}
        {!same(list, now) && (
          <Btn busy={busy} onClick={save}>
            Save questions
          </Btn>
        )}
      </div>
    </>
  );
}

function CutOff() {
  const e = useEv();
  const had = e.refundUntil ?? "";
  const [until, setUntil] = useState(had);
  const { busy, error, run } = useSaving();
  const last = e.start?.slice(0, 10);
  const bad =
    until && until !== had
      ? until < TODAY
        ? "This day has gone"
        : last && until > last
          ? "Choose a day before the event starts"
          : undefined
      : undefined;
  const keep = (refundUntil: string | null) =>
    run(
      () => setCheckout(e, { refundUntil }),
      refundUntil ? `Refunds open until ${day(refundUntil)}` : "Saved",
    );
  return (
    <Card title="If somebody changes their mind">
      <div className="grid gap-5">
        <p className="k-soft leading-relaxed">
          {had && had >= TODAY
            ? `Up to the end of ${day(had)}, buyers get their money back without asking you. After that they have to ask, and you decide.`
            : "Buyers have to ask, and you decide each one. Give them a last day here and refunds up to then go out by themselves."}
        </p>
        <Field
          label="Last day for a refund without asking"
          type="date"
          min={TODAY}
          max={last}
          value={until}
          onChange={(x) => setUntil(x.target.value)}
          error={bad}
        />
        <FormAlert message={error} />
        <div className="k-acts">
          {until !== had && (
            <Btn
              busy={busy}
              disabled={!!bad}
              onClick={() => void keep(until || null)}
            >
              Save
            </Btn>
          )}
          {had && until === had && (
            <Btn
              kind="soft"
              busy={busy}
              onClick={async () => {
                if (await keep(null)) setUntil("");
              }}
            >
              Ask me every time instead
            </Btn>
          )}
        </div>
      </div>
    </Card>
  );
}

/** What a buyer is asked, and told about refunds. Only on real events. */
export function AtCheckout() {
  return (
    <div className="ev-two">
      <div className="ev-gap">
        <Questions />
      </div>
      <CutOff />
    </div>
  );
}
