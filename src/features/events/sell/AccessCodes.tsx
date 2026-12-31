import { useState } from "react";
import {
  Btn,
  Confirm,
  Empty,
  Field,
  Notice,
  Sheet,
  Status,
  Table,
} from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { toast } from "@/kit/toast";
import { showMistake } from "@/lib/showMistake";
import { copy, daysTo, shortDay, TODAY } from "../lib";
import { tap, useSaving } from "../live/saving";
import { Head } from "../parts/bits";
import { useEv } from "../parts/useEv";
import type { AccessCode } from "../types";
import { addAccessCode, deleteAccessCode, editAccessCode } from "./actions";
import { badCode, tidyCode, tierNames } from "./codeRules";
import { PickTiers } from "./Codes";

function CodeSheet({
  had,
  onClose,
}: {
  had: AccessCode | null;
  onClose: () => void;
}) {
  const e = useEv();
  const hidden = e.tiers.filter((t) => t.hidden || had?.tiers.includes(t.id));
  const [code, setCode] = useState("");
  const [label, setLabel] = useState(had?.label ?? "");
  const [tiers, setTiers] = useState(
    had?.tiers ?? (hidden.length === 1 ? [hidden[0].id] : []),
  );
  const [ends, setEnds] = useState(had?.ends ?? "");
  const [tried, setTried] = useState(false);
  const [made, setMade] = useState(false);
  const { busy, error, run } = useSaving();
  const clean = tidyCode(code);
  const bad = {
    code: had
      ? undefined
      : clean
        ? badCode(clean)
        : "Type a code, for example MEMBERS26",
    tiers: tiers.length ? undefined : "Choose the tickets it shows",
    ends:
      ends && ends < TODAY && ends !== had?.ends
        ? "This day has gone"
        : undefined,
  };
  const save = async () => {
    setTried(true);
    showMistake();
    if (bad.code || bad.tiers || bad.ends) return;
    const rest = { label: label.trim(), tiers, ends: ends || null };
    if (had) {
      if (await run(() => editAccessCode(e, had.id, rest), "Code saved"))
        onClose();
    } else if (await run(() => addAccessCode(e, { code: clean, ...rest })))
      setMade(true);
  };
  if (made)
    return (
      <Sheet
        open
        onClose={onClose}
        title="Your code is ready"
        actions={
          <>
            <Btn
              onClick={async () =>
                toast(
                  (await copy(clean))
                    ? "Code copied"
                    : "We couldn’t copy it. Write it down instead",
                )
              }
            >
              Copy code
            </Btn>
            <Btn kind="ghost" onClick={onClose}>
              Done
            </Btn>
          </>
        }
      >
        <p className="text-2xl font-extrabold tracking-wide">{clean}</p>
        <p className="k-soft mt-3 leading-relaxed">
          Keep it somewhere now. We can’t show it to you again. Typing it on
          your page shows: {tierNames(e, tiers)}.
        </p>
      </Sheet>
    );
  return (
    <Sheet
      open
      onClose={onClose}
      title={had ? had.label : "New code for hidden tickets"}
      actions={
        <Btn busy={busy} onClick={save}>
          {had ? "Save" : "Create code"}
        </Btn>
      }
    >
      <div className="k-form ev-form gap-5!">
        {!had && (
          <Field
            label="Code"
            value={code}
            onChange={(x) => setCode(x.target.value.toUpperCase())}
            error={tried ? bad.code : undefined}
            hint="3 to 24 letters and numbers"
            autoComplete="off"
          />
        )}
        <Field
          label="Who it’s for"
          value={label}
          maxLength={80}
          onChange={(x) => setLabel(x.target.value)}
          placeholder="Members"
          hint="Only your team sees this"
        />
        <PickTiers
          label="Tickets it shows"
          every={null}
          tiers={hidden}
          value={tiers}
          onPick={setTiers}
          error={tried ? bad.tiers : undefined}
        />
        <Field
          label="Last day"
          type="date"
          min={TODAY}
          value={ends}
          onChange={(x) => setEnds(x.target.value)}
          error={tried ? bad.ends : undefined}
          hint="Leave empty to stop it yourself"
        />
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

/** Codes that show tickets left off the page. Only on real events. */
export function AccessCodes() {
  const e = useEv();
  const codes = e.accessCodes ?? [];
  const [open, setOpen] = useState<AccessCode | "new" | null>(null);
  const [gone, setGone] = useState<AccessCode | null>(null);
  const { busy, error, run } = useSaving();
  const hiding = e.tiers.some((t) => t.hidden);
  return (
    <>
      <Head
        title="Codes for hidden tickets"
        note="People type one on your page to see tickets that aren’t shown to everybody."
        action={
          hiding && (
            <Btn small kind="soft" onClick={() => setOpen("new")}>
              New code
            </Btn>
          )
        }
      />
      {!hiding && !codes.length ? (
        <Notice title="You haven’t hidden any tickets">
          Open a ticket and turn on “Hide it until someone types a code”. Then
          make its code here.
        </Notice>
      ) : (
        <div className="k-card flush">
          <Table
            label="Codes for hidden tickets"
            rows={codes}
            keyOf={(c) => c.id}
            empty={
              <Empty title="Nobody can see your hidden tickets yet">
                Make a code and share it with the people they’re for.
              </Empty>
            }
            columns={[
              { head: "Who it’s for", cell: (c) => <b>{c.label}</b> },
              { head: "Shows", cell: (c) => tierNames(e, c.tiers) },
              {
                head: "Ends",
                cell: (c) => (c.ends ? shortDay(c.ends) : "When you stop it"),
              },
              {
                head: "",
                cell: (c) => (
                  <span className="inline-flex flex-wrap justify-end gap-2">
                    <Btn
                      small
                      kind="soft"
                      aria-label={`Edit ${c.label}`}
                      onClick={() => setOpen(c)}
                    >
                      Edit
                    </Btn>
                    {c.ends && daysTo(c.ends) < 0 ? (
                      <Status>Ended</Status>
                    ) : (
                      <Btn
                        small
                        kind="soft"
                        onClick={() =>
                          void tap(
                            () => editAccessCode(e, c.id, { on: !c.on }),
                            c.on ? "Code switched off" : "Code switched on",
                          )
                        }
                      >
                        {c.on ? "Switch off" : "Switch on"}
                      </Btn>
                    )}
                    <Btn
                      small
                      kind="soft"
                      aria-label={`Delete ${c.label}`}
                      onClick={() => setGone(c)}
                    >
                      Delete
                    </Btn>
                  </span>
                ),
                end: true,
              },
            ]}
          />
        </div>
      )}
      {open && (
        <CodeSheet
          key={open === "new" ? "new" : open.id}
          had={open === "new" ? null : open}
          onClose={() => setOpen(null)}
        />
      )}
      <Confirm
        open={!!gone}
        onClose={() => setGone(null)}
        title={`Delete the code for ${gone?.label}?`}
        action="Delete code"
        danger
        busy={busy}
        onConfirm={async () => {
          if (
            gone &&
            (await run(() => deleteAccessCode(e, gone.id), "Code deleted"))
          )
            setGone(null);
        }}
      >
        Anybody who types it won’t see the tickets any more. Tickets already
        bought still work.
        {error && (
          <div className="mt-4 text-(--text)">
            <FormAlert message={error} />
          </div>
        )}
      </Confirm>
    </>
  );
}
