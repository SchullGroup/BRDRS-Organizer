import { useState, type ReactNode } from "react";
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
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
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
import { blockers, holding, jobs, totals } from "../stats";
import { cancel, postpone, publish, removeEvent, unpublish } from "../store";
import type { Ev } from "../types";

export type Plan = "publish" | "unpublish" | "postpone" | "cancel" | "delete";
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
  const missing = blockers(e);
  const later = jobs(e).filter((j) => !j.done && !j.must);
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
  return (
    <Sheet
      open
      onClose={onClose}
      title={again ? "Put the page back up?" : "Publish and start selling?"}
      actions={
        <>
          <Btn
            onClick={() => {
              publish(e.id);
              setDone(true);
            }}
          >
            {again ? "Publish again" : "Publish event"}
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
  return (
    <Sheet
      open
      onClose={onClose}
      title="Take the page down?"
      actions={
        <>
          <Btn
            kind="danger"
            onClick={() => {
              unpublish(e.id);
              toast("Page taken down", {
                label: "Undo",
                run: () => publish(e.id),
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
  const go = () => {
    setTried(true);
    showMistake();
    if (bad || !reason.trim()) return;
    postpone(
      e.id,
      known === "yes"
        ? { start: `${start}T${from}`, end: `${addDays(start, span)}T${to}` }
        : null,
      reason.trim(),
      until,
    );
    toast(
      known === "yes"
        ? "Event moved. Ticket holders have been told"
        : "Event postponed. Ticket holders have been told",
    );
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Postpone ${e.name}`}
      side
      actions={
        <>
          <Btn onClick={go}>Postpone and tell everyone</Btn>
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
              value: many(t.people, "person", "people"),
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
                known === "yes" ? "Stay open" : "Pause until you set a date",
            },
          ]}
        />
      </div>
    </Sheet>
  );
}

function Cancel({ e, onClose }: Props) {
  const t = totals(e);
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
            onClick={() => {
              setTried(true);
              showMistake();
              if (!match || !reason.trim()) return;
              cancel(e.id, reason.trim());
              toast("Event cancelled. Refunds have started");
              onClose();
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
              value: many(t.people, "person", "people"),
            },
            ...(parts.length > 1
              ? parts.map(([label, n]) => ({
                  label: `${label}, refunded`,
                  value: money(n, e.currency),
                }))
              : []),
            {
              label: parts.length > 1 ? "Refunded in all" : "Refunded in full",
              value: <b>{money(total, e.currency)}</b>,
            },
            { label: "Where it goes", value: "Back to how each person paid" },
            { label: "Their codes", value: "Stop working at the door" },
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
      </div>
    </Sheet>
  );
}

function Remove({ e, onClose }: Props) {
  const go = useNavigate();
  const [sure, setSure] = useState(false);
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
            onClick={() => {
              go("/events?tab=drafts");
              removeEvent(e.id);
              toast("Draft deleted");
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
    </Sheet>
  );
}

const SHEETS = {
  publish: Publish,
  unpublish: Unpublish,
  postpone: Postpone,
  cancel: Cancel,
  delete: Remove,
};
/** Every change of plan, one sheet each. */
export function Plans({ plan, ...props }: Props & { plan: Plan | null }) {
  const Open = plan && SHEETS[plan];
  return Open ? <Open {...props} /> : null;
}
