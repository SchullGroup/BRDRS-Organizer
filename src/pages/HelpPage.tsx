import { useId, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Btn, Card, Empty, Page, Pills, SearchBox } from "@/kit/kit";
import { ANSWERS, type About, type Answer } from "./help-answers";

const ABOUT = [
  { id: "all", name: "Everything" },
  { id: "trips", name: "Group trips" },
  { id: "events", name: "Events" },
] as const;
const matches = (a: Answer, words: string[]) => {
  const all = `${a.q} ${a.a.join(" ")}`.toLowerCase();
  return words.every((w) => all.includes(w));
};

/** One page of short answers. Search opens the matches; `?about=events` starts on events. */
export function HelpPage() {
  const [params, setParams] = useSearchParams(),
    [find, setFind] = useState(params.get("find") ?? "");
  const about = (ABOUT.find((x) => x.id === params.get("about"))?.id ??
      "all") as About | "all",
    words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const list = ANSWERS.filter(
    (a) => (about === "all" || a.about === about) && matches(a, words),
  );
  const pick = (id: string) =>
    setParams(
      (p) => {
        if (id === "all") p.delete("about");
        else p.set("about", id);
        return p;
      },
      { replace: true },
    );
  return (
    <Page title="How can we help?" narrow>
      <SearchBox label="Search help" value={find} onChange={setFind} />
      <div className="mt-4">
        <Pills label="About" items={[...ABOUT]} value={about} onPick={pick} />
      </div>
      <p className="sr-only" role="status">
        {list.length} {list.length === 1 ? "answer" : "answers"}
      </p>
      {list.length ? (
        <div className="mt-8 divide-y divide-(--line) border-y border-(--line)">
          {list.map((a) => (
            <One
              key={`${a.q}${words.length > 0 && list.length < 4}`}
              a={a}
              open={words.length > 0 && list.length < 4}
            />
          ))}
        </div>
      ) : (
        <div className="mt-8">
          <Empty
            mood="lost"
            title="We don’t have that one"
            actions={
              <Btn
                kind="soft"
                onClick={() => {
                  setFind("");
                  pick("all");
                }}
              >
                See every answer
              </Btn>
            }
          >
            Try one word, or ask us below.
          </Empty>
        </div>
      )}
      <div className="mt-10">
        <Card
          title="Still stuck?"
          note="Tell us the trip or event, and what you were trying to do."
        >
          <Btn href="mailto:partners@brdrs.app">Email partners@brdrs.app</Btn>
        </Card>
      </div>
    </Page>
  );
}

function One({ a, open: start }: { a: Answer; open: boolean }) {
  const [open, setOpen] = useState(start),
    id = useId();
  return (
    <div>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex min-h-16 w-full cursor-pointer items-center justify-between gap-6 rounded-lg py-4 text-left font-sans text-[17px] font-semibold tracking-normal focus-visible:outline-3 focus-visible:outline-(--ink)"
        >
          {a.q}
          <span
            aria-hidden
            className={`relative size-3.5 shrink-0 transition-transform duration-200 before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:rounded before:bg-current after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:rounded after:bg-current ${open ? "rotate-45" : ""}`}
          />
        </button>
      </h2>
      <div
        id={id}
        hidden={!open}
        className="max-w-prose space-y-3 pb-7 leading-relaxed text-(--soft)"
      >
        {a.a.map((p) => (
          <p key={p}>{p}</p>
        ))}
        {a.go && (
          <p className="pt-2">
            <Btn small kind="soft" to={a.go.to}>
              {a.go.label}
            </Btn>
          </p>
        )}
      </div>
    </div>
  );
}
