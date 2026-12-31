import { useCallback, useEffect, useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { Btn, Card, RowLink, SearchBox, Select, Status } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import { api, errorMessage } from "@/services/api/client";
import { clock } from "../lib";
import { useSaving } from "../live/saving";
import { useEv } from "../parts/useEv";
import type { Answer, Row } from "./liveDoor";
import { saying } from "./scan";
import { spotName } from "./spots";

/** For the desk: someone whose code won't scan, or who was let in by mistake. */
export function Find({
  day,
  again,
}: {
  day: string;
  again: () => Promise<void>;
}) {
  const e = useEv();
  const [q, setQ] = useState("");
  const [gate, setGate] = useState(e.gates[0]);
  const [got, setGot] = useState<{ q: string; rows: Row[] } | null>(null);
  const [doing, setDoing] = useState("");
  const { error, run, clear } = useSaving();
  const [no, setNo] = useState("");
  const words = q.trim();
  const at = `/organiser/events/${e.id}/door`;
  const look = useCallback(
    async (words: string) => {
      const rows = await api.get<Row[]>(`${at}/search`, {
        query: { q: words },
      });
      return { q: words, rows };
    },
    [at],
  );
  useEffect(() => {
    if (words.length < 2) return;
    let gone = false;
    const t = setTimeout(
      () =>
        look(words).then(
          (found) => !gone && setGot(found),
          (failure) =>
            !gone &&
            setNo(errorMessage(failure, "That didn’t work. Try again")),
        ),
      250,
    );
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [words, look]);

  const act = (t: Row) => {
    const name = t.name ?? "No name yet";
    const was = t.in[day];
    setDoing(t.hash);
    setNo("");
    void run(async () => {
      if (was) {
        await api.post(`${at}/undo`, { code: t.hash, spot: was.gate, day });
        toast(`${name} is back outside`);
      } else {
        const a = await api.post<Answer>(`${at}/scan`, {
          code: t.hash,
          spot: gate,
        });
        const spot = { id: gate, kind: "gate" as const, name: gate, note: "" };
        const { say, why } = saying(a.verdict, spot, {
          was: a.was ?? undefined,
          days: t.days,
          tier: t.tier ?? "",
        });
        if (a.verdict === "valid") toast(`${name} is in`);
        else setNo(`${name}: ${say}. ${why}`);
      }
      await Promise.all([again(), look(words).then(setGot)]);
    }).finally(() => setDoing(""));
  };
  const rows = words.length > 1 && got?.q === words ? got.rows : [];
  return (
    <Card
      title="Find someone"
      note="For a code that won’t scan, or someone let in by mistake."
      action={
        <Btn small kind="soft" to={eventPath(e.id, "attendees")}>
          Everyone
        </Btn>
      }
    >
      <div className="k-form gap-4!">
        <SearchBox
          label="Name, email or order"
          value={q}
          onChange={(to) => {
            setQ(to);
            setNo("");
            clear();
          }}
        />
        {e.gates.length > 1 && (
          <Select
            label="They’re coming in at"
            value={gate}
            onChange={(x) => setGate(x.target.value)}
          >
            {e.gates.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </Select>
        )}
        <FormAlert message={error || no} />
        {rows.length > 0 && (
          <div className="-mx-3">
            {rows.map((t) => {
              const was = t.in[day];
              const wont =
                t.state === "refunded"
                  ? "Refunded"
                  : !t.days.includes(day) && "Another day";
              return (
                <RowLink
                  key={t.hash}
                  title={t.name ?? "No name yet"}
                  note={
                    was
                      ? `In at ${clock(was.at)}, ${spotName(e, was.gate)}`
                      : (t.tier ?? "")
                  }
                  end={
                    wont && !was ? (
                      <Status>{wont}</Status>
                    ) : (
                      <Btn
                        small
                        kind={was ? "ghost" : "soft"}
                        busy={doing === t.hash}
                        onClick={() => !doing && act(t)}
                      >
                        {was ? "Undo" : "Let in"}
                      </Btn>
                    )
                  }
                />
              );
            })}
          </div>
        )}
        {words.length > 1 && got?.q === words && !rows.length && (
          <p className="k-soft leading-normal">
            Nobody found for “{words}”. Check the spelling, or try the email
            they paid with.
          </p>
        )}
      </div>
    </Card>
  );
}
