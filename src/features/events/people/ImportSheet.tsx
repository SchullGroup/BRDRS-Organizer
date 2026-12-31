import { useMemo, useState } from "react";
import {
  Btn,
  Drop,
  Outcome,
  Select,
  Sheet,
  Status,
  Table,
  TextArea,
} from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { downloadCsv } from "@/lib/csv";
import { many, num } from "../lib";
import { useSaving } from "../live/saving";
import { useEv } from "../parts/useEv";
import { firstOpen, left, tierName } from "../stats";
import { giveTickets } from "../store";
import { parseList } from "./parse";

/** Bring guests in from a spreadsheet or a pasted list. */
export function ImportSheet({ onClose }: { onClose: () => void }) {
  const e = useEv();
  const [text, setText] = useState("");
  const [fileBad, setFileBad] = useState(false);
  const [tier, setTier] = useState(firstOpen(e));
  const [step, setStep] = useState<"add" | "check" | "done">("add");
  const [sent, setSent] = useState(0);
  const { busy, error, run } = useSaving();
  const known = useMemo(
    () =>
      new Set(
        e.guests
          .filter((g) => g.state === "valid")
          .map((g) => g.email.toLowerCase()),
      ),
    [e.guests],
  );
  const rows = useMemo(() => parseList(text, known), [text, known]);
  const good = rows.filter((r) => !r.bad);
  const t = e.tiers.find((x) => x.id === tier);
  const room = t ? left(e, t) : 0;
  const over = good.length > room;

  if (step === "done")
    return (
      <Sheet
        open
        onClose={onClose}
        title="Import people"
        actions={<Btn onClick={onClose}>Done</Btn>}
      >
        <Outcome mood="happy" title={`${many(sent, "ticket")} sent`}>
          Each person has a {tierName(e, tier)} ticket in their inbox.
        </Outcome>
      </Sheet>
    );
  if (step === "check")
    return (
      <Sheet
        open
        onClose={onClose}
        title={`${many(rows.length, "person", "people")} found`}
        actions={
          <>
            <Btn
              disabled={!good.length || over}
              busy={busy}
              onClick={async () => {
                const people = good.map((r) => ({
                  name: r.name || null,
                  email: r.email,
                }));
                if (!(await run(() => giveTickets(e.id, tier, people)))) return;
                setSent(people.length);
                setStep("done");
              }}
            >
              Send {many(good.length, "ticket")}
            </Btn>
            <Btn kind="soft" onClick={() => setStep("add")}>
              Back
            </Btn>
          </>
        }
      >
        <div className="ev-gap">
          <FormAlert message={error} />
          <Select
            label="Give them"
            value={tier}
            onChange={(x) => setTier(x.target.value)}
            error={
              over
                ? `Only ${num(room)} left. Raise the capacity in Tickets, or import fewer people`
                : undefined
            }
            hint={`${num(room)} left. Imported tickets are free.`}
          >
            {e.tiers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
          {rows.length > good.length && (
            <p className="k-soft">
              {many(rows.length - good.length, "row")} will be skipped. Fix{" "}
              {rows.length - good.length === 1 ? "it" : "them"} in your list, or
              leave {rows.length - good.length === 1 ? "it" : "them"} out.
            </p>
          )}
          <div className="ev-scrollbox k-card flush">
            <Table
              label="People in your list"
              rows={[...rows]
                .sort((a, b) => Number(!!b.bad) - Number(!!a.bad))
                .slice(0, 60)}
              keyOf={(r) => `${r.email}${r.name}${r.bad}`}
              columns={[
                {
                  head: "Name",
                  cell: (r) => (
                    <>
                      <b>{r.name || "No name"}</b>
                      <small>{r.email || "No email"}</small>
                    </>
                  ),
                },
                {
                  head: "",
                  cell: (r) => (
                    <Status tone={r.bad ? "warn" : "good"}>
                      {r.bad ?? "Ready"}
                    </Status>
                  ),
                  end: true,
                },
              ]}
            />
          </div>
        </div>
      </Sheet>
    );
  return (
    <Sheet
      open
      onClose={onClose}
      title="Import people"
      actions={
        <Btn
          disabled={!rows.length || !e.tiers.length}
          onClick={() => setStep("check")}
        >
          {rows.length
            ? `Check ${many(rows.length, "person", "people")}`
            : "Check the list"}
        </Btn>
      }
    >
      <div className="k-form gap-5!">
        <Drop
          label="Choose a CSV file"
          hint="Two columns: name and email"
          accept=".csv,text/csv,text/plain"
          onFiles={(f) => {
            const ok = f[0] && /\.(csv|txt)$/i.test(f[0].name);
            setFileBad(!!f[0] && !ok);
            if (ok) void f[0].text().then(setText);
          }}
        />
        {fileBad && (
          <p className="font-semibold text-(--bad)" role="alert">
            We can’t read that file. In your spreadsheet choose Download, then
            CSV.
          </p>
        )}
        <TextArea
          label="Or paste your list"
          rows={6}
          value={text}
          onChange={(x) => setText(x.target.value)}
          placeholder={
            "Amara Obi, amara@example.com\nKojo Mensah, kojo@example.com"
          }
          hint="One person on each line"
        />
        <Btn
          kind="ghost"
          small
          className="justify-self-start"
          onClick={() =>
            downloadCsv("guest-list-example.csv", [
              ["Name", "Email"],
              ["Amara Obi", "amara@example.com"],
              ["Kojo Mensah", "kojo@example.com"],
            ])
          }
        >
          Download an example file
        </Btn>
      </div>
    </Sheet>
  );
}
