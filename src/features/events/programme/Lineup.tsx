import { useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import {
  Avatar,
  Btn,
  Confirm,
  Empty,
  Field,
  Notice,
  Page,
  Pills,
  RowLink,
  Sheet,
  Status,
  TextArea,
} from "@/kit/kit";
import { toast } from "@/kit/toast";
import { showMistake } from "@/lib/showMistake";
import { isEmail, many, newId, useShow, useTitle } from "../lib";
import { may } from "../live/may";
import { useSaving } from "../live/saving";
import { Head, PhotoPick } from "../parts/bits";
import { SortList } from "../parts/SortList";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import type { Person } from "../types";
import { askAgain, deletePerson, orderPeople, savePerson } from "./actions";

const BILL = [
  { id: "1", name: "Biggest" },
  { id: "2", name: "Medium" },
  { id: "3", name: "Smaller" },
] as const;

function PersonSheet({
  person,
  onClose,
}: {
  person: Person | null;
  onClose: () => void;
}) {
  const e = useEv();
  const [p, setP] = useState<Person>(
    person ?? {
      id: newId(),
      name: "",
      role: "",
      about: "",
      bill: 2,
      state: "invited",
    },
  );
  const [ask, setAsk] = useState("yes");
  const [email, setEmail] = useState(person?.email ?? "");
  const [tried, setTried] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { busy, error, run } = useSaving();
  const edits = may(e, "page");
  // A real invite can go to a mistyped address, so it can be put right.
  const asks =
    (!person && ask === "yes") || (LIVE && person?.state === "invited");
  const plays = e.sessions.filter((s) => s.people.includes(p.id)).length;
  const badEmail =
    asks && p.state === "invited" && !isEmail(email)
      ? "Enter an email, so we know where to send the invite"
      : undefined;
  const save = async () => {
    setTried(true);
    showMistake();
    if (!p.name.trim() || badEmail) return;
    const next = {
      ...p,
      name: p.name.trim(),
      ...(asks && { email: email.trim() }),
      state: person
        ? p.state
        : ask === "yes"
          ? ("invited" as const)
          : ("confirmed" as const),
    };
    const saved = await run(
      () => savePerson(e, { was: person, to: next }),
      person
        ? "Saved"
        : ask === "yes"
          ? `Invite sent to ${next.name}`
          : `${next.name} is on your page`,
    );
    if (saved) onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={person ? person.name : "Add someone"}
      actions={
        edits && (
          <>
            <Btn busy={busy} onClick={save}>
              {person
                ? "Save"
                : ask === "yes"
                  ? "Add and send invite"
                  : "Add to line-up"}
            </Btn>
            {person && (
              <Btn kind="ghost" onClick={() => setRemoving(true)}>
                Remove
              </Btn>
            )}
          </>
        )
      }
    >
      <fieldset disabled={!edits} className="k-form ev-form min-w-0 gap-5!">
        {person?.state === "invited" && (
          <Notice
            tone="warn"
            title="Waiting for a yes"
            actions={
              edits && (
                <>
                  <Btn
                    small
                    kind="white"
                    onClick={() => {
                      setP({ ...p, state: "confirmed" });
                      toast(
                        "Marked as confirmed. Save to add them to your page",
                      );
                    }}
                  >
                    They’ve said yes
                  </Btn>
                  {(!LIVE || person.email) && (
                    <Btn
                      small
                      kind="soft"
                      onClick={() =>
                        askAgain(
                          e,
                          "lineup",
                          p.id,
                          person.email ?? p.name,
                          `Invite sent again to ${person.email ?? p.name}`,
                        )
                      }
                    >
                      Send invite again
                    </Btn>
                  )}
                </>
              )
            }
          >
            They show on your page once they confirm.
          </Notice>
        )}
        <Field
          label="Name"
          value={p.name}
          onChange={(x) => setP({ ...p, name: x.target.value })}
          maxLength={80}
          error={
            tried && !p.name.trim()
              ? "Add their name, as they want it on the poster"
              : undefined
          }
          autoComplete="off"
        />
        <Field
          label="What they do"
          value={p.role}
          onChange={(x) => setP({ ...p, role: x.target.value })}
          maxLength={120}
          placeholder="DJ, first hour"
          autoComplete="off"
        />
        <TextArea
          label="About them"
          value={p.about}
          onChange={(x) => setP({ ...p, about: x.target.value })}
          maxLength={2000}
        />
        <div className="grid gap-3">
          <span className="k-legend">Size of their name</span>
          <Pills
            label="Size of their name"
            value={String(p.bill) as "1" | "2" | "3"}
            onPick={(b) => setP({ ...p, bill: Number(b) as Person["bill"] })}
            items={BILL}
          />
        </div>
        <div className="grid gap-3">
          <span className="k-legend">Photo</span>
          <PhotoPick
            value={p.img ?? ""}
            onPick={(img) => setP({ ...p, img })}
          />
          {p.img && (
            <Btn
              small
              kind="ghost"
              className="justify-self-start"
              onClick={() => setP({ ...p, img: undefined })}
            >
              No photo
            </Btn>
          )}
        </div>
        {!person && (
          <>
            <Pills
              label="Do they need to confirm?"
              value={ask}
              onPick={setAsk}
              items={[
                { id: "yes", name: "Ask them to confirm" },
                { id: "no", name: "They’ve already said yes" },
              ]}
            />
          </>
        )}
        {asks && (
          <Field
            label="Their email, or their manager’s"
            type="email"
            value={email}
            onChange={(x) => setEmail(x.target.value)}
            error={tried ? badEmail : undefined}
            hint="They get a link to accept, and to check how their name is spelled"
            autoComplete="off"
          />
        )}
        <FormAlert message={error} />
      </fieldset>
      <Confirm
        open={removing}
        onClose={() => setRemoving(false)}
        title={`Remove ${p.name}?`}
        action="Remove"
        danger
        busy={busy}
        onConfirm={async () => {
          if (await run(() => deletePerson(e, p.id), `${p.name} removed`))
            onClose();
          else setRemoving(false);
        }}
      >
        {plays
          ? `They come off your page and out of ${many(plays, "session")}. The sessions stay.`
          : "They come off your page. You can add them again."}
      </Confirm>
    </Sheet>
  );
}

export function Lineup() {
  const e = useEv();
  useTitle(`Line-up, ${e.name}`);
  const empty = useShow() === "empty";
  const edits = may(e, "page");
  const { adding, add, close } = useTab(["lineup"] as const);
  const [open, setOpen] = useState<string | null>(null);
  const people = empty ? [] : e.people;
  const on = people.filter((p) => p.state === "confirmed");
  const off = people.filter((p) => p.state !== "confirmed");
  const person = people.find((p) => p.id === open) ?? null;
  const sheet = (person || (adding && edits)) && (
    <PersonSheet
      key={person?.id ?? "new"}
      person={person}
      onClose={() => {
        setOpen(null);
        if (adding) close();
      }}
    />
  );
  if (!people.length)
    return (
      <Page title="Line-up">
        <Empty
          title="Who’s on?"
          actions={edits && <Btn onClick={add}>Add someone</Btn>}
        >
          Speakers, DJs, bands, hosts. Start with the name people will come for.
        </Empty>
        {sheet}
      </Page>
    );
  return (
    <Page
      title="Line-up"
      intro={edits && "Drag to change the order on your page."}
      actions={edits && <Btn onClick={add}>Add someone</Btn>}
    >
      <div className="ev-bill">
        <SortList
          label="Line-up, in order"
          items={on}
          keyOf={(p) => p.id}
          nameOf={(p) => p.name}
          still={!edits}
          onOrder={(next) => orderPeople(e, [...next, ...off])}
        >
          {(p) => (
            <button
              type="button"
              className="act"
              data-bill={p.bill}
              onClick={() => setOpen(p.id)}
            >
              <span>
                <b>{p.name}</b>
                <small>{p.role}</small>
              </span>
              {p.img && <img src={p.img} alt="" />}
            </button>
          )}
        </SortList>
      </div>
      {off.length > 0 && (
        <>
          <Head
            title="Not on your page yet"
            note="They appear once they confirm."
          />
          <div className="ev-rows">
            {off.map((p) => (
              <RowLink
                key={p.id}
                onClick={() => setOpen(p.id)}
                icon={<Avatar name={p.name} src={p.img} />}
                title={p.name}
                note={p.role}
                end={
                  <Status tone={p.state === "declined" ? "bad" : "warn"}>
                    {p.state === "declined" ? "Said no" : "Waiting for a yes"}
                  </Status>
                }
              />
            ))}
          </div>
        </>
      )}
      {sheet}
    </Page>
  );
}
