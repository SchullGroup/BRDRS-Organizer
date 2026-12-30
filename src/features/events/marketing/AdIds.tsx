import { useState } from "react";
import { Btn, Field } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { showMistake } from "@/lib/showMistake";
import { Head } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { edit } from "../store";
import { ADS, marketing, readAd } from "./sums";
import type { AdId, Marketing } from "./types";

/** The IDs ad companies give out, so their ads can count what happens on the event page. */
export function AdIds({ saved }: { saved: Marketing["ads"] }) {
  const e = useEv();
  const [typed, setTyped] = useState(saved);
  const [tried, setTried] = useState(false);
  const read = (id: AdId) => readAd(id, typed[id]);
  const changed = ADS.some((a) => typed[a.id].trim() !== saved[a.id]);
  const save = () => {
    setTried(true);
    showMistake();
    if (ADS.some((a) => read(a.id) === null)) return;
    const ads = {
      meta: read("meta") ?? "",
      google: read("google") ?? "",
      tiktok: read("tiktok") ?? "",
    };
    edit(e.id, (x) => ({ marketing: { ...marketing(x), ads } }));
    setTyped(ads);
    setTried(false);
    toast("Ad tracking saved");
  };
  return (
    <section className="ev-gap">
      {/* TODO(backend): the event page loads each one only after someone accepts cookies. */}
      <Head
        title="Ad tracking"
        note="Paste an ID from your ad account and it goes on your event page, so your ads can count visits and sales. It only counts people who accept cookies."
      />
      <form
        className="mk-ads"
        onSubmit={(x) => {
          x.preventDefault();
          save();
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
        <Btn type="submit" kind="soft" disabled={!changed}>
          {changed || !ADS.some((a) => saved[a.id]) ? "Save" : "Saved"}
        </Btn>
      </form>
    </section>
  );
}
