import { useEffect, useState } from "react";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import {
  Btn,
  Confirm,
  Empty,
  Field,
  Notice,
  Page,
  Select,
  Sheet,
  Stats,
  Status,
  Table,
  type Tone,
} from "@/kit/kit";
import { toast } from "@/kit/toast";
import { downloadCsv } from "@/lib/csv";
import { showMistake } from "@/lib/showMistake";
import { isEmail, many, money, newId, num, useShow, useTitle } from "../lib";
import { may } from "../live/may";
import { useSaving } from "../live/saving";
import { Head } from "../parts/bits";
import { MoneyField } from "../parts/MoneyField";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import type { Stand } from "../types";
import {
  askAgain,
  deleteStand,
  saveStand,
  visitorsOf,
  type Visitors,
} from "./actions";

const STATE: Record<Stand["state"], { tone: Tone; name: string }> = {
  asked: { tone: "info", name: "Asked to come" },
  invited: { tone: "plain", name: "Invited" },
  unpaid: { tone: "warn", name: "Not paid yet" },
  confirmed: { tone: "good", name: "Confirmed" },
};

/** Who stopped by, counted when a stand scans someone's code. */
function Visits({ stand }: { stand: Stand }) {
  const e = useEv();
  const [seen, setSeen] = useState<Visitors | "failed" | null>(null);
  useEffect(() => {
    let here = true;
    visitorsOf(e, stand.id).then(
      (v) => here && setSeen(v),
      () => here && setSeen("failed"),
    );
    return () => {
      here = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each time the sheet opens
  }, []);
  if (!seen) return null;
  if (seen === "failed")
    return (
      <p className="k-soft">
        We couldn’t load who stopped by. Close this and open it again.
      </p>
    );
  const { visitors, shared } = seen;
  return (
    <div className="grid gap-3">
      <span className="k-legend">Who stopped by</span>
      <p className="k-soft">
        {!visitors
          ? "Nobody yet. People add a stand from their badge on the day."
          : `${many(visitors, "person", "people")}. ${shared.length ? `${num(shared.length)} said this stand can have their name and email.` : "None of them has said this stand can have their details."}`}
      </p>
      {shared.length > 0 && (
        <Btn
          small
          kind="soft"
          className="justify-self-start"
          onClick={() =>
            downloadCsv(`${e.slug ?? e.id}-${stand.name}-visitors.csv`, [
              ["Name", "Email", "Stopped by"],
              ...shared.map((v) => [v.name, v.email, v.at.replace("T", " ")]),
            ])
          }
        >
          Export their details
        </Btn>
      )}
    </div>
  );
}

/** Say yes to a request, invite someone new, or change a stand that's already agreed. */
function StandSheet({
  stand,
  onClose,
}: {
  stand: Stand | null;
  onClose: () => void;
}) {
  const e = useEv();
  const usual = e.stands.find((s) => s.fee)?.fee ?? 0;
  const [s, setS] = useState<Stand>(
    stand ?? {
      id: newId(),
      name: "",
      sells: "",
      contact: "",
      stand: null,
      fee: usual,
      state: "invited",
    },
  );
  const [tried, setTried] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { busy, error, run } = useSaving();
  const edits = may(e, "page");
  const saying = stand?.state === "asked";
  const taken = e.stands.find(
    (o) =>
      o.id !== s.id &&
      o.stand &&
      o.stand.toLowerCase() === s.stand?.trim().toLowerCase(),
  );
  const bad = {
    name: !s.name.trim() ? "Add their name" : undefined,
    contact: !isEmail(s.contact) ? "Enter their email" : undefined,
    stand: taken
      ? `${taken.name} is on ${taken.stand}`
      : saying && !s.stand?.trim()
        ? "Give them a stand"
        : undefined,
  };
  const save = async () => {
    setTried(true);
    showMistake();
    if (Object.values(bad).some(Boolean)) return;
    const next: Stand = {
      ...s,
      name: s.name.trim(),
      contact: s.contact.trim(),
      stand: s.stand?.trim() || null,
      state: saying ? (s.fee ? "unpaid" : "confirmed") : s.state,
    };
    const saved = await run(
      () => saveStand(e, { was: stand, to: next }),
      saying
        ? `${s.name} accepted${s.fee ? ", and sent their fee to pay" : ""}`
        : stand
          ? "Saved"
          : `Invite sent to ${s.name}`,
    );
    if (saved) onClose();
  };
  const remove = async () => {
    const gone = await run(
      () => deleteStand(e, s.id),
      saying ? `${s.name} has been told no` : `${s.name} removed`,
    );
    if (gone) onClose();
    else setRemoving(false);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={stand ? stand.name : "Invite a vendor"}
      actions={
        edits && (
          <>
            <Btn busy={busy} onClick={save}>
              {saying ? "Say yes" : stand ? "Save" : "Send invite"}
            </Btn>
            {stand && (
              <Btn kind="ghost" onClick={() => setRemoving(true)}>
                {saying ? "Say no" : "Remove"}
              </Btn>
            )}
          </>
        )
      }
    >
      <fieldset disabled={!edits} className="k-form min-w-0 gap-5!">
        {stand?.state === "unpaid" && (
          <div className="k-notice" data-tone="warn">
            <b>{money(s.fee, e.currency)} not paid yet</b>
            <p>Their stand is held until they pay.</p>
            {edits && (
              <div className="k-acts">
                <Btn
                  small
                  kind="white"
                  onClick={() =>
                    askAgain(
                      e,
                      "stands",
                      s.id,
                      stand.contact,
                      `Reminder sent to ${stand.contact}`,
                    )
                  }
                >
                  Send a reminder
                </Btn>
                <Btn
                  small
                  kind="soft"
                  onClick={() => {
                    setS({ ...s, state: "confirmed", direct: true });
                    toast("Marked as paid. Save to confirm it");
                  }}
                >
                  They’ve paid me directly
                </Btn>
              </div>
            )}
          </div>
        )}
        {stand?.state === "invited" && s.state === "invited" && (
          <Notice
            tone="info"
            title="They haven’t answered yet"
            actions={
              edits && (
                <>
                  <Btn
                    small
                    kind="white"
                    onClick={() => {
                      setS({ ...s, state: s.fee ? "unpaid" : "confirmed" });
                      toast("Marked as coming. Save to confirm it");
                    }}
                  >
                    They’ve said yes
                  </Btn>
                  <Btn
                    small
                    kind="soft"
                    onClick={() =>
                      askAgain(
                        e,
                        "stands",
                        s.id,
                        stand.contact,
                        `Invite sent again to ${stand.contact}`,
                      )
                    }
                  >
                    Send invite again
                  </Btn>
                </>
              )
            }
          >
            They show on your page once they accept
            {s.fee ? " and pay" : ""}.
          </Notice>
        )}
        <Field
          label="Name"
          value={s.name}
          onChange={(x) => setS({ ...s, name: x.target.value })}
          maxLength={80}
          error={tried ? bad.name : undefined}
          autoComplete="off"
        />
        <Field
          label="What they sell or show"
          value={s.sells}
          onChange={(x) => setS({ ...s, sells: x.target.value })}
          maxLength={120}
          autoComplete="off"
        />
        <Field
          label="Email"
          type="email"
          value={s.contact}
          onChange={(x) => setS({ ...s, contact: x.target.value })}
          error={tried ? bad.contact : undefined}
          autoComplete="off"
        />
        <div className="k-two items-start">
          <Field
            label="Stand"
            value={s.stand ?? ""}
            onChange={(x) => setS({ ...s, stand: x.target.value })}
            maxLength={20}
            error={tried || taken ? bad.stand : undefined}
            hint="The number or name on your map"
            autoComplete="off"
          />
          <MoneyField
            label="Fee"
            currency={e.currency}
            value={s.fee || null}
            onValue={(n) => setS({ ...s, fee: n ?? 0 })}
            hint="Leave empty if it’s free"
          />
        </div>
        {LIVE && e.places.length > 0 && (
          <Select
            label="Place on the map"
            value={e.places.some((p) => p.id === s.place) ? s.place : ""}
            onChange={(x) => setS({ ...s, place: x.target.value })}
            hint="People who tap it see who’s there"
          >
            <option value="">Not on the map</option>
            {e.places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        )}
        {LIVE && stand?.state === "confirmed" && may(e, "people") && (
          <Visits stand={stand} />
        )}
        <FormAlert message={error} />
      </fieldset>
      <Confirm
        open={removing}
        onClose={() => setRemoving(false)}
        title={saying ? `Say no to ${s.name}?` : `Remove ${s.name}?`}
        action={saying ? "Say no" : "Remove"}
        danger
        busy={busy}
        onConfirm={remove}
      >
        {saying
          ? "We send them a polite email. They can ask again next time."
          : s.state === "confirmed" && s.fee
            ? `They come off your page and their stand opens up. Their ${money(s.fee, e.currency)} fee isn’t sent back by itself, so settle that with them.`
            : "They come off your page and their stand opens up."}
      </Confirm>
    </Sheet>
  );
}

export function Stands() {
  const e = useEv();
  useTitle(`Vendors, ${e.name}`);
  const empty = useShow() === "empty";
  const edits = may(e, "page");
  const { adding, add, close } = useTab(["stands"] as const);
  const [open, setOpen] = useState<string | null>(null);
  const stands = empty ? [] : e.stands;
  const stand = stands.find((s) => s.id === open) ?? null;
  const asked = stands.filter((s) => s.state === "asked");
  const rest = stands.filter((s) => s.state !== "asked");
  const sum = (state: Stand["state"]) =>
    stands.filter((s) => s.state === state).reduce((n, s) => n + s.fee, 0);
  const sheet = (stand || (adding && edits)) && (
    <StandSheet
      key={stand?.id ?? "new"}
      stand={stand}
      onClose={() => {
        setOpen(null);
        if (adding) close();
      }}
    />
  );
  if (!stands.length)
    return (
      <Page title="Vendors">
        <Empty
          title="No vendors yet"
          actions={edits && <Btn onClick={add}>Invite a vendor</Btn>}
        >
          Food, drinks, crafts, sponsors with a table. Invite them, set a fee,
          and give each one a place on the map.
        </Empty>
        {sheet}
      </Page>
    );
  return (
    <Page
      title="Vendors"
      actions={edits && <Btn onClick={add}>Invite a vendor</Btn>}
    >
      <Stats
        label="Stands"
        items={[
          {
            label: "Confirmed",
            value: num(stands.filter((s) => s.state === "confirmed").length),
          },
          { label: "Fees paid", value: money(sum("confirmed"), e.currency) },
          { label: "Fees to come", value: money(sum("unpaid"), e.currency) },
        ]}
      />
      {asked.length > 0 && (
        <>
          <Head title={`${many(asked.length, "request")} to answer`} />
          <div className="ev-asks">
            {asked.map((s) => (
              <article key={s.id}>
                <div>
                  <h3>{s.name}</h3>
                  <p>
                    {s.sells}, {s.contact}
                  </p>
                </div>
                <Btn kind="white" onClick={() => setOpen(s.id)}>
                  {edits ? "Answer" : "Look"}
                </Btn>
              </article>
            ))}
          </div>
        </>
      )}
      <div className="k-card flush">
        <Table
          label="Vendors"
          rows={rest}
          keyOf={(s) => s.id}
          onOpen={(s) => setOpen(s.id)}
          columns={[
            {
              head: "Name",
              cell: (s) => (
                <>
                  <b>{s.name}</b>
                  <small>{s.contact}</small>
                </>
              ),
            },
            { head: "Sells", cell: (s) => s.sells },
            {
              head: "Stand",
              cell: (s) =>
                s.stand ?? <span className="k-soft">Not placed</span>,
            },
            {
              head: "Status",
              cell: (s) => (
                <Status tone={STATE[s.state].tone}>
                  {STATE[s.state].name}
                </Status>
              ),
            },
            {
              head: "Fee",
              cell: (s) => (s.fee ? money(s.fee, e.currency) : "Free"),
              end: true,
            },
          ]}
        />
      </div>
      {sheet}
    </Page>
  );
}
