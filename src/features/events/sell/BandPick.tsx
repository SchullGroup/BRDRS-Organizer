import { useEffect, useState } from "react";
import { Card, Select } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { api } from "@/services/api/client";
import { may } from "../live/may";
import { useSaving } from "../live/saving";
import { useEv } from "../parts/useEv";
import { save } from "../store";

interface Mine {
  name: string;
  role: string;
  carnivals: { entryId: string; name: string }[];
}

/** Which band's costumes this event shows. Only for people who help run one. */
export function BandPick() {
  const e = useEv();
  const { busy, error, run } = useSaving();
  const [mine, setMine] = useState<Mine[]>([]);
  useEffect(() => {
    let current = true;
    // Without the list there's nothing to choose from, so the card stays away.
    api.get<Mine[]>("/carnival/manage/bands").then(
      (all) => current && setMine(all),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, []);
  const now = e.masBand;
  const items = mine
    .filter((b) => ["owner", "manager"].includes(b.role.toLowerCase()))
    .flatMap((b) =>
      b.carnivals.map((c) => ({ id: c.entryId, name: `${b.name}, ${c.name}` })),
    );
  const theirs = now && !items.some((i) => i.id === now.entryId);
  if (theirs)
    items.push({ id: now.entryId, name: `${now.name}, ${now.carnival}` });
  if (!items.length) return null;
  return (
    <Card title="Mas band">
      <div className="grid gap-3">
        <Select
          label="Band for this event"
          hint={
            theirs
              ? `Only someone who runs ${now.name} can put it back if you take it off.`
              : "Adds Costumes to your menu: sections, sizes, deposits and balances. They stay the band’s, with the band’s own team and money."
          }
          value={now?.entryId ?? ""}
          disabled={busy || !may(e, "run")}
          onChange={(x) => {
            const entryId = x.target.value || null;
            void run(
              () => save(e.id, (at) => api.put(`${at}/band`, { entryId }), {}),
              entryId
                ? "Costumes are in your menu"
                : "Band taken off this event",
            );
          }}
        >
          <option value="">No band</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </Select>
        <FormAlert message={error} />
      </div>
    </Card>
  );
}
