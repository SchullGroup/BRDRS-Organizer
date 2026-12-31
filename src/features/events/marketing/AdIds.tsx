import { useState } from "react";
import { Btn, Field } from "@/kit/kit";
import { LIVE } from "@/config/env";
import { FormAlert } from "@/components/ui/FormAlert";
import { showMistake } from "@/lib/showMistake";
import { Head } from "../parts/bits";
import { useSaving } from "../live/saving";
import { useEv } from "../parts/useEv";
import { setAds } from "./actions";
import { ADS, readAd } from "./sums";
import type { AdId, Marketing } from "./types";

/** The IDs ad companies give out, so their ads can count what happens on the event page. */
export function AdIds({ saved }: { saved: Marketing["ads"] }) {
  const e = useEv();
  const [typed, setTyped] = useState(saved);
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useSaving();
  const read = (id: AdId) => readAd(id, typed[id]);
  const changed = ADS.some((a) => typed[a.id].trim() !== saved[a.id]);
  const save = async () => {
    setTried(true);
    showMistake();
    if (ADS.some((a) => read(a.id) === null)) return;
    const ads = {
      meta: read("meta") ?? "",
      google: read("google") ?? "",
      tiktok: read("tiktok") ?? "",
    };
    if (!(await run(() => setAds(e, ads), "Ad tracking saved"))) return;
    setTyped(ads);
    setTried(false);
  };
  return (
    <section className="ev-gap">
      <Head
        title="Ad tracking"
        note={
          // TODO(website): one sentence for both once the event page asks about cookies and loads these.
          LIVE
            ? "Paste an ID from your ad account and we’ll keep it with your event. Event pages don’t use these yet, so your ads won’t count visits or sales until they do."
            : "Paste an ID from your ad account and it goes on your event page, so your ads can count visits and sales. It only counts people who accept cookies."
        }
      />
      <form
        className="mk-ads"
        onSubmit={(x) => {
          x.preventDefault();
          void save();
        }}
        noValidate
      >
        {ADS.map((a) => (
          <Field
            key={a.id}
            label={a.name}
            value={typed[a.id]}
            onChange={(x) => setTyped({ ...typed, [a.id]: x.target.value })}
            error={tried && read(a.id) === null ? a.wrong : undefined}
            hint={a.hint}
            placeholder={a.example}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        ))}
        <Btn type="submit" kind="soft" busy={busy} disabled={!changed}>
          {changed || !ADS.some((a) => saved[a.id]) ? "Save" : "Saved"}
        </Btn>
      </form>
      <FormAlert message={error} />
    </section>
  );
}
