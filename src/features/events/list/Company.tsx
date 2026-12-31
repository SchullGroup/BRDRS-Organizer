import { useEffect, useState } from "react";
import { Btn, Field, Notice, Select, Sheet, TextArea } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { showMistake } from "@/lib/showMistake";
import { api } from "@/services/api/client";
import { sentence } from "../lib";
import { useSaving } from "../live/saving";
import { Countries } from "../parts/fields";
import { ABROAD } from "../places";
import {
  badHost,
  fetchCompanies,
  NEW,
  type Company,
  type Host,
} from "./actions";

const Based = (props: Omit<Parameters<typeof Select>[0], "label">) => (
  <Select label="Where are you based?" {...props}>
    <Countries>
      <optgroup label="Somewhere else">
        {ABROAD.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </optgroup>
    </Countries>
  </Select>
);

export function HostFields({
  all,
  v,
  set,
  bad,
}: {
  all: Company[];
  v: Host;
  set: (change: Partial<Host>) => void;
  bad: ReturnType<typeof badHost>;
}) {
  return (
    <>
      {all.length > 0 && (
        <Select
          label="Who’s putting it on?"
          value={v.id}
          onChange={(x) => set({ id: x.target.value })}
          error={bad.host}
        >
          <option value="" disabled>
            Choose a company
          </option>
          {all.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          {/* BRDRS reads one new company at a time. */}
          {!all.some((c) => c.status === "waiting") && (
            <option value={NEW}>Another company</option>
          )}
        </Select>
      )}
      {v.id === NEW && (
        <div className="k-two items-start">
          <Field
            label={all.length ? "Its name" : "Who’s putting it on?"}
            value={v.name}
            maxLength={80}
            onChange={(x) => set({ name: x.target.value })}
            error={bad.hostName}
            hint="Your company, or the name people know you by. It’s on the page"
            autoComplete="organization"
          />
          <Based
            value={v.country}
            onChange={(x) => set({ country: x.target.value })}
            error={bad.hostCountry}
          />
        </div>
      )}
    </>
  );
}

function Answer({
  c,
  onClose,
}: {
  c: Company;
  onClose: (sent: boolean) => void;
}) {
  const [v, setV] = useState({
    name: c.name,
    about: c.about,
    website: c.website ?? "",
    instagram: c.instagram ?? "",
    country: c.country,
    city: c.city,
  });
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useSaving();
  const set = (change: Partial<typeof v>) =>
    setV((old) => ({ ...old, ...change }));
  const site = v.website.trim();
  const send = async () => {
    setTried(true);
    showMistake();
    if (!v.name.trim()) return;
    const ok = await run(
      () =>
        api.patch(`/organiser/companies/${c.id}`, {
          ...v,
          website: site
            ? /^https?:/.test(site)
              ? site
              : `https://${site}`
            : null,
          instagram: v.instagram.trim() || null,
        }),
      "Sent back to BRDRS",
    );
    if (ok) onClose(true);
  };
  return (
    <Sheet
      open
      side
      onClose={() => onClose(false)}
      title={`About ${c.name}`}
      actions={
        <>
          <Btn busy={busy} onClick={send}>
            Send it back
          </Btn>
          <Btn kind="soft" onClick={() => onClose(false)}>
            Not now
          </Btn>
        </>
      }
    >
      <div className="k-form ev-form">
        <Notice tone="warn" title="What BRDRS asked for">
          {sentence(c.note ?? "")}
        </Notice>
        <Field
          label="Name"
          value={v.name}
          maxLength={80}
          onChange={(x) => set({ name: x.target.value })}
          error={
            tried && !v.name.trim() ? "Give the company a name" : undefined
          }
        />
        <TextArea
          label="What you do"
          value={v.about}
          maxLength={2000}
          onChange={(x) => set({ about: x.target.value })}
          hint="Events you’ve run, and who comes"
        />
        <Field
          label="Website"
          type="url"
          value={v.website}
          onChange={(x) => set({ website: x.target.value })}
          placeholder="kolaevents.com"
        />
        <Field
          label="Instagram"
          value={v.instagram}
          maxLength={60}
          onChange={(x) => set({ instagram: x.target.value })}
        />
        <div className="k-two items-start">
          <Based
            value={v.country}
            onChange={(x) => set({ country: x.target.value })}
          />
          <Field
            label="City"
            value={v.city}
            maxLength={60}
            onChange={(x) => set({ city: x.target.value })}
          />
        </div>
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

/** What BRDRS has said about their companies, when it stops them selling. */
export function CompanyNews() {
  const [all, setAll] = useState<Company[]>([]);
  const [open, setOpen] = useState<Company | null>(null);
  const load = () => {
    if (LIVE) fetchCompanies().then(setAll, () => {});
  };
  useEffect(load, []);
  return (
    <>
      {all.map((c) =>
        c.status === "changes" ? (
          <Notice
            key={c.id}
            tone="warn"
            title={`BRDRS needs something changed at ${c.name}`}
            actions={
              c.role === "owner" && (
                <Btn small onClick={() => setOpen(c)}>
                  Change it
                </Btn>
              )
            }
          >
            {sentence(c.note ?? "")} Its events can’t sell until this is done.
            {c.role !== "owner" && " Only the company’s owner can answer."}
          </Notice>
        ) : (
          c.status === "declined" && (
            <Notice
              key={c.id}
              tone="bad"
              title={`${c.name} can’t sell tickets on BRDRS`}
            >
              {c.note}
            </Notice>
          )
        ),
      )}
      {open && (
        <Answer
          c={open}
          onClose={(sent) => {
            setOpen(null);
            if (sent) load();
          }}
        />
      )}
    </>
  );
}
