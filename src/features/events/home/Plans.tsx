import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Btn,
  Field,
  Lines,
  Notice,
  Pills,
  Select,
  Sheet,
  TextArea,
  Toggle,
} from "@/kit/kit";
import { KitLink } from "@/kit/link";
import { Mascot } from "@/kit/Mascot";
import { toast } from "@/kit/toast";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { api } from "@/services/api/client";
import { showMistake } from "@/lib/showMistake";
import { copyEvent } from "../list/actions";
import {
  addDays,
  copy,
  day,
  eventDays,
  liveUrl,
  many,
  money,
  shortUrl,
  TODAY,
  when,
} from "../lib";
import { at } from "../live/load";
import { tap, useSaving } from "../live/saving";
import { blockers, holding, jobs, totals } from "../stats";
import { cancel, postpone, publish, removeEvent, unpublish } from "../store";
import type { Ev } from "../types";

interface Props {
  e: Ev;
  onClose: () => void;
}

/** What each person with a ticket will notice. Shown before anything that affects them. */
const Holders = ({
  rows,
}: {
  rows: { label: ReactNode; value: ReactNode }[];
}) => (
  <div className="ev-holders">
    <h3>What happens to ticket holders</h3>
    <Lines rows={rows} />
  </div>
);

function Publish({ e, onClose }: Props) {
  const [done, setDone] = useState(false);
  const { busy, error, run } = useSaving();
  const missing = blockers(e);
  const later = jobs(e).filter((j) => !j.done && !j.must);
  // A first event is read by BRDRS before anyone can buy, so nobody should be sharing the link yet.
  if (done && e.status === "checking")
    return (
      <Sheet
        open
        onClose={onClose}
        title="Sent to BRDRS to check"
        actions={<Btn onClick={onClose}>Done</Btn>}
      >
        <div className="grid justify-items-center gap-4 text-center">
          <Mascot mood="waiting" size={190} />
          <p className="k-soft max-w-[40ch] leading-relaxed">
            We read every new event before it sells. We’ll email you when it’s
            on sale, or if something needs changing. You can keep working on it.
          </p>
        </div>
      </Sheet>
    );
  if (done)
    return (
      <Sheet
        open
        onClose={onClose}
        title={`${e.name} is on sale`}
        actions={
          <>
            <Btn href={liveUrl(e)}>View live page</Btn>
            <Btn
              kind="soft"
              onClick={async () =>
                toast(
                  (await copy(liveUrl(e)))
                    ? "Link copied"
                    : "Copy the link from the address bar on the live page",
                )
              }
            >
              Copy link
            </Btn>
          </>
        }
      >
        <div className="grid justify-items-center gap-4 text-center">
          <Mascot mood="happy" size={190} />
          <p className="k-soft max-w-[40ch] leading-relaxed">
            Anyone with the link can see the page and buy a ticket. Share it,
            and the first order shows up on your event home.
          </p>
          <p className="font-semibold">{shortUrl(e)}</p>
        </div>
      </Sheet>
    );
  if (missing.length)
    return (
      <Sheet
        open
        onClose={onClose}
        title="Not quite ready"
        actions={
          <Btn kind="soft" onClick={onClose}>
            Close
          </Btn>
        }
      >
        <p className="k-soft mb-4 leading-relaxed">
          People can’t buy a ticket without{" "}
          {missing.length === 1 ? "this" : "these"}:
        </p>
        <ul className="ev-jobs">
          {missing.map((j) => (
            <li key={j.id}>
              <KitLink to={eventPath(e.id, j.to)}>
                <span className="box" />
                <span>
                  <b>{j.title}</b>
                  <small>{j.note}</small>
                </span>
              </KitLink>
            </li>
          ))}
        </ul>
      </Sheet>
    );
  const again = e.status === "unpublished";
  const resend = e.status === "changes";
  return (
    <Sheet
      open
      onClose={onClose}
      title={
        again
          ? "Put the page back up?"
          : resend
            ? "Send it back to BRDRS?"
            : "Publish and start selling?"
      }
      actions={
        <>
          <Btn
            busy={busy}
            onClick={async () => {
              if (await run(() => publish(e.id))) setDone(true);
            }}
          >
            {again
              ? "Publish again"
              : resend
                ? "Send it back"
                : "Publish event"}
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Not yet
          </Btn>
        </>
      }
    >
      <Lines
        rows={[
          { label: "Page", value: shortUrl(e) },
          { label: "Dates", value: when(e) },
          { label: "Venue", value: `${e.venue}, ${e.city}` },
          { label: "On sale", value: e.tiers.map((t) => t.name).join(", ") },
        ]}
      />
      {error && (
        <div className="mt-4">
          <FormAlert message={error} />
        </div>
      )}
      {LIVE && e.status === "draft" && (
        <p className="k-soft mt-4 leading-relaxed">
          BRDRS reads a new event before it sells. We’ll email you when it’s on
          sale.
        </p>
      )}
      {later.length > 0 && (
        <p className="k-soft mt-4 leading-relaxed">
          You can add the rest while it sells:{" "}
          {later.map((j) => j.title.toLowerCase()).join(", ")}.
        </p>
      )}
    </Sheet>
  );
}

function Unpublish({ e, onClose }: Props) {
  const t = totals(e);
  const { busy, error, run } = useSaving();
  return (
    <Sheet
      open
      onClose={onClose}
      title="Take the page down?"
      actions={
        <>
          <Btn
            kind="danger"
            busy={busy}
            onClick={async () => {
              if (!(await run(() => unpublish(e.id)))) return;
              toast("Page taken down", {
                label: "Undo",
                run: () => void tap(() => publish(e.id), "Page back up"),
              });
              onClose();
            }}
          >
            Take page down
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Keep it up
          </Btn>
        </>
      }
    >
      <p className="k-soft mb-5 leading-relaxed">
        The page stops loading and nobody new can buy. You can put it back at
        any time.
      </p>
      <Holders
        rows={[
          {
            label: "Tickets already bought",
            value: `${many(t.people, "person keeps", "people keep")} theirs`,
          },
          { label: "Their ticket and code", value: "Still in their account" },
          { label: "Message", value: "None. Send one if they should know" },
          { label: "Refunds", value: "None" },
        ]}
      />
      {error && (
        <div className="mt-4">
          <FormAlert message={error} />
        </div>
      )}
    </Sheet>
  );
}

function Postpone({ e, onClose }: Props) {
  const t = totals(e);
  const days = eventDays(e);
  const [known, setKnown] = useState<"yes" | "no">("yes");
  const [start, setStart] = useState(e.start ? addDays(e.start, 7) : "");
  const [reason, setReason] = useState("");
  const [window, setWindow] = useState("14");
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useSaving();
  const from = (e.start ?? "T18:00").slice(11);
  const to = (e.end ?? "T23:00").slice(11);
  const span =
    e.start && e.end
      ? Math.round(
          (Date.parse(e.end.slice(0, 10)) - Date.parse(e.start.slice(0, 10))) /
            864e5,
        )
      : 0;
  const bad =
    known === "yes" && (!start || start <= TODAY)
      ? "Choose a day after today"
      : undefined;
  const until = window === "none" ? null : addDays(TODAY, Number(window));
  const go = async () => {
    setTried(true);
    showMistake();
    if (bad || !reason.trim()) return;
    const ok = await run(
      () =>
        postpone(
          e.id,
          known === "yes"
            ? {
                start: `${start}T${from}`,
                end: `${addDays(start, span)}T${to}`,
              }
            : null,
          reason.trim(),
          window === "none" ? 0 : (Number(window) as 7 | 14 | 30),
        ),
      known === "yes"
        ? "Event moved. Ticket holders have been told"
        : "Event postponed. Ticket holders have been told",
    );
    if (ok) onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Postpone ${e.name}`}
      side
      actions={
        <>
          <Btn busy={busy} onClick={go}>
            Postpone and tell everyone
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Not now
          </Btn>
        </>
      }
    >
      <div className="k-form ev-form">
        <div className="grid gap-3">
          <span className="k-legend">Do you have a new date?</span>
          <Pills
            label="Do you have a new date?"
            value={known}
            onPick={setKnown}
            items={[
              { id: "yes", name: "Yes" },
              { id: "no", name: "Not yet" },
            ]}
          />
        </div>
        {known === "yes" && (
          <Field
            label={days.length > 1 ? "New first day" : "New day"}
            type="date"
            min={addDays(TODAY, 1)}
            value={start}
            onChange={(x) => setStart(x.target.value)}
            error={tried ? bad : undefined}
            hint={
              start && days.length > 1
                ? `Runs to ${day(addDays(start, days.length - 1), true)}, same times`
                : "Same start and end times"
            }
          />
        )}
        <TextArea
          label="Tell people why"
          value={reason}
          onChange={(x) => setReason(x.target.value)}
          placeholder="The grounds are flooded and need a week to dry out."
          error={
            tried && !reason.trim()
              ? "Write a short reason. Ticket holders will read it"
              : undefined
          }
        />
        <Select
          label="How long can people ask for a refund?"
          value={window}
          onChange={(x) => setWindow(x.target.value)}
          hint={
            until
              ? `Until ${day(until, true)}`
              : "Your own refund rules still apply"
          }
        >
          <option value="7">7 days</option>
          <option value="14">14 days</option>
          <option value="30">30 days</option>
          <option value="none">Don’t offer refunds for this</option>
        </Select>
        <Holders
          rows={[
            {
              label: "Told now, by email and push",
              value: LIVE
                ? "Everyone we have an email for"
                : many(t.people, "person", "people"),
            },
            {
              label: "Their tickets",
              value:
                known === "yes"
                  ? "Move to the new date"
                  : "Stay valid for the new date",
            },
            {
              label: "Refunds",
              value: until ? "Full price, if they ask in time" : "Not offered",
            },
            {
              label: "New sales",
              value:
                known !== "yes"
                  ? "Pause until you set a date"
                  : e.status === "unpublished"
                    ? "Open again, and the page goes back up"
                    : "Stay open",
            },
          ]}
        />
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

/** What cancelling would send back, worked out by the backend. */
interface Back {
  refunds: { currency: Ev["currency"]; amount: number }[];
  /** How many people hear about it. */
  told: number;
}
function Cancel({ e, onClose }: Props) {
  const t = totals(e);
  const [back, setBack] = useState<Back | null>(null);
  const { busy, error, run } = useSaving();
  const ask = () =>
    void run(async () => setBack(await api.get<Back>(`${at(e.id)}/cancel`)));
  useEffect(() => {
    if (LIVE) ask();
    // Asked once, when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { costumes, merch, fees, total } = holding(e);
  const all = [
    ["Tickets", t.net],
    ["Costume deposits and balances", costumes],
    ["Merch", merch],
    ["Vendor fees", fees],
  ] as const;
  const parts = all.filter(([, n]) => n > 0);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const match = typed.trim().toLowerCase() === e.name.toLowerCase();
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={`Cancel ${e.name}`}
      actions={
        <>
          <Btn
            kind="danger"
            busy={busy}
            // Nobody should agree to this before they've seen what it costs.
            disabled={LIVE && !back}
            onClick={async () => {
              setTried(true);
              showMistake();
              if (!match || !reason.trim()) return;
              const ok = await run(
                () => cancel(e.id, typed.trim(), reason.trim()),
                "Event cancelled. Refunds have started",
              );
              if (ok) onClose();
            }}
          >
            Cancel event and refund everyone
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Keep the event
          </Btn>
        </>
      }
    >
      <div className="k-form ev-form">
        <Notice tone="bad" title="This can’t be undone">
          If you might run it later, postpone it instead. Tickets then stay
          valid and nobody has to buy again.
        </Notice>
        <Holders
          rows={[
            {
              label: "Told now, by email and push",
              value: LIVE
                ? back
                  ? many(back.told, "person", "people")
                  : "Everyone we have an email for"
                : many(t.people, "person", "people"),
            },
            ...(!LIVE && parts.length > 1
              ? parts.map(([label, n]) => ({
                  label: `${label}, refunded`,
                  value: money(n, e.currency),
                }))
              : []),
            {
              label:
                !LIVE && parts.length > 1
                  ? "Refunded in all"
                  : "Refunded in full",
              value: (
                <b>
                  {!LIVE
                    ? money(total, e.currency)
                    : !back
                      ? busy
                        ? "Working it out"
                        : "We couldn’t work it out"
                      : back.refunds
                          .map((r) => money(r.amount, r.currency))
                          .join(" and ") || "Nothing to refund"}
                </b>
              ),
            },
            { label: "Where it goes", value: "Back to how each person paid" },
            { label: "Their codes", value: "Stop working at the door" },
            // They were bought from the band, so cancelling this doesn't touch them.
            ...(e.masBand
              ? [
                  {
                    label: `${e.masBand.name} costumes`,
                    value: "Carry on, because they belong to the band",
                  },
                ]
              : []),
          ]}
        />
        <TextArea
          label="Tell people why"
          value={reason}
          onChange={(x) => setReason(x.target.value)}
          error={
            tried && !reason.trim()
              ? "Write a short reason. Ticket holders will read it"
              : undefined
          }
        />
        <Field
          label={`Type “${e.name}” to confirm`}
          value={typed}
          onChange={(x) => setTyped(x.target.value)}
          autoComplete="off"
          error={
            tried && !match ? `Type the name exactly: ${e.name}` : undefined
          }
        />
        <FormAlert message={back ? error : ""} />
        {LIVE && !back && !busy && (
          <div className="k-acts">
            <Btn small kind="soft" onClick={ask}>
              Work out the refunds again
            </Btn>
          </div>
        )}
      </div>
    </Sheet>
  );
}

function Remove({ e, onClose }: Props) {
  const go = useNavigate();
  const [sure, setSure] = useState(false);
  const { busy, error, run } = useSaving();
  return (
    <Sheet
      open
      onClose={onClose}
      title="Delete this draft?"
      actions={
        <>
          <Btn
            kind="danger"
            disabled={!sure}
            busy={busy}
            onClick={async () => {
              if (!LIVE) go("/events?tab=drafts");
              if (await run(() => removeEvent(e.id), "Draft deleted"))
                go("/events?tab=drafts", { replace: !LIVE });
            }}
          >
            Delete draft
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Keep it
          </Btn>
        </>
      }
    >
      <p className="k-soft mb-5 leading-relaxed">
        Everything you’ve set up for {e.name} goes, and we can’t bring it back.
        Nobody has bought a ticket, so nobody is told.
      </p>
      <Toggle title="Yes, delete it for good" on={sure} onChange={setSure} />
      {error && (
        <div className="mt-4">
          <FormAlert message={error} />
        </div>
      )}
    </Sheet>
  );
}

/** Real events only. Dates, orders, guests and the team aren't copied. */
function Copy({ e, onClose }: Props) {
  const go = useNavigate();
  const [name, setName] = useState(e.name);
  const { busy, error, run } = useSaving();
  return (
    <Sheet
      open
      onClose={onClose}
      title="Copy this event"
      actions={
        <>
          <Btn
            busy={busy}
            onClick={() => {
              showMistake();
              if (name.trim())
                void run(
                  async () => go(eventPath(await copyEvent(e.id, name.trim()))),
                  "Copied to a new draft",
                );
            }}
          >
            Make the copy
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Not now
          </Btn>
        </>
      }
    >
      <div className="k-form gap-5!">
        <p className="k-soft leading-relaxed">
          You get a new draft with the same page, venue, map and tickets. Set
          its dates before you publish. Orders and guests stay here.
        </p>
        <Field
          label="What’s the new one called?"
          value={name}
          maxLength={80}
          onChange={(x) => setName(x.target.value)}
          error={name.trim() ? undefined : "Give it a name"}
          autoComplete="off"
        />
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

const SHEETS = {
  copy: Copy,
  publish: Publish,
  unpublish: Unpublish,
  postpone: Postpone,
  cancel: Cancel,
  delete: Remove,
};
export type Plan = keyof typeof SHEETS;
/** Every change of plan, one sheet each. */
export function Plans({ plan, ...props }: Props & { plan: Plan | null }) {
  const Open = plan && SHEETS[plan];
  return Open ? <Open {...props} /> : null;
}
