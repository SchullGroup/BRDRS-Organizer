import { useState } from "react";
import { Shuffle } from "lucide-react";
import { LIVE } from "@/config/env";
import { Btn, Card, Notice, Page, PickOne, Pills, Toggle } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import { many, num, useShow, useTitle } from "../lib";
import { may } from "../live/may";
import { tap } from "../live/saving";
import { useEv } from "../parts/useEv";
import type { BadgeDesign } from "../types";
import { BATCHES, SIZES, wearers, type Batch } from "./badge";
import { BadgeCard } from "./BadgeCard";
import { PhonePreview, PhoneRules } from "./PhoneBadge";
import { onPhone, rulesOf, type When } from "./phoneRules";
import { askForNames, setBadge } from "./printing";

export function Badges() {
  const e = useEv();
  useTitle(`Badges, ${e.name}`);
  const b = e.badge;
  const [phone, setPhone] = useState(useShow() === "phone");
  const [time, setTime] = useState<When>("day");
  const [side, setSide] = useState<"front" | "back">("front");
  const [at, setAt] = useState(0);
  const [which, setWhich] = useState<Batch[]>(["guests", "people", "team"]);
  const edits = may(e, "page");
  const put = (change: Partial<BadgeDesign>) => void setBadge(e, change);
  const [asking, setAsking] = useState(false);
  // One of each kind to look at: someone on the bill, someone on the team, a guest, and a very long name.
  const guests = wearers(e, ["guests"]);
  const faces = [
    ...(LIVE && phone ? guests.filter((g) => g.name).slice(0, 5) : []),
    ...(LIVE && phone ? [] : wearers(e, ["people"]).slice(0, 1)),
    ...(LIVE && phone
      ? []
      : [...guests.slice(0, 1), ...wearers(e, ["team"]).slice(0, 1)]),
    {
      id: "long",
      name: "Oluwaseyifunmi Adebayo-Richardson",
      kind: e.tiers[0]?.name ?? "Guest",
      role: "A long name, to be sure it fits",
      days: e.tiers[0]?.days ?? [],
    },
    ...wearers(e, ["blank"]).slice(0, 1),
  ];
  const who = faces[at % faces.length];
  const all = wearers(e, which);
  const sheets = Math.ceil(all.length / SIZES[b.size].page);
  const nameless = (phone && !LIVE ? rulesOf(b).who : which).includes("guests")
    ? guests.filter((g) => !g.name).length
    : 0;
  const twoSides = b.back !== "blank" && b.size === "a6";
  const askNames = nameless > 0 && (
    <Notice
      title={`${many(nameless, "ticket")} ${nameless === 1 ? "has" : "have"} no name yet`}
      actions={
        <Btn
          small
          kind="white"
          busy={asking}
          onClick={async () => {
            setAsking(true);
            await tap(async () => {
              const asked = await askForNames(e, nameless);
              toast(
                asked === 1
                  ? "Asked 1 person to add their names"
                  : `Asked ${num(asked)} people to add their names`,
              );
            });
            setAsking(false);
          }}
        >
          Ask for names
        </Btn>
      }
    >
      {phone
        ? "Their badge appears once the ticket has a name."
        : "Those badges print with a line to write on."}
    </Notice>
  );

  return (
    <Page title="Badges" intro={edits && "Changes save as you go."}>
      <div className="bg-desk">
        <div
          className="bg-show"
          data-size={phone ? "phone" : b.size}
          data-off={(phone && !onPhone(e)) || undefined}
        >
          <div
            className="turn"
            data-side={side}
            key={`${who.id}${side}${phone ? time : ""}`}
          >
            {phone ? (
              <PhonePreview
                e={e}
                // What the badge on the live page shows.
                b={
                  LIVE ? { ...b, company: true, photo: false, days: false } : b
                }
                who={who}
                at={time}
              />
            ) : (
              <BadgeCard e={e} b={b} who={who} side={side} />
            )}
          </div>
          <div className="k-bar justify-center">
            {phone && (
              <Pills
                label="When"
                value={time}
                onPick={setTime}
                items={[
                  { id: "before", name: "Before the day" },
                  { id: "day", name: "On the day" },
                ]}
              />
            )}
            {!phone && b.size === "a6" && (
              <Pills
                label="Side"
                value={side}
                onPick={setSide}
                items={[
                  { id: "front", name: "Front" },
                  { id: "back", name: "Back" },
                ]}
              />
            )}
            <Btn
              kind="soft"
              small
              onClick={() => {
                setAt(at + 1);
                setSide("front");
              }}
            >
              <Shuffle aria-hidden />
              Someone else
            </Btn>
          </div>
        </div>
        <fieldset disabled={!edits} className="grid min-w-0 gap-7">
          <PickOne<BadgeDesign["size"] | "phone">
            label="Kind of badge"
            value={phone ? "phone" : b.size}
            onPick={(size) => {
              setPhone(size === "phone");
              setSide("front");
              if (size !== "phone") put({ size });
            }}
            items={[
              ...(Object.keys(SIZES) as BadgeDesign["size"][]).map((id) => ({
                id,
                title: SIZES[id].name,
                note: SIZES[id].note,
              })),
              {
                id: "phone",
                title: "On their phone",
                note: "In the BRDRS app, even with no signal",
              },
            ]}
          />
          {phone && <PhoneRules e={e} b={b} put={put} />}
          {phone && onPhone(e) && askNames}
          <div className="grid gap-3" hidden={phone && (LIVE || !onPhone(e))}>
            {phone ? (
              <span className="k-legend">
                What it shows, the same as your printed ones
              </span>
            ) : (
              <Toggle
                title="Print in your event colour"
                note="Off saves ink and prints on white"
                on={b.accent}
                onChange={(accent) => put({ accent })}
              />
            )}
            <Toggle
              title="What they do"
              note={
                LIVE
                  ? "For your line-up and team. Guests have their name and ticket"
                  : "Speakers have this already. Guests add their own when they name their ticket"
              }
              on={b.company}
              onChange={(company) => put({ company })}
            />
            {(phone || b.size !== "wrist") && (
              <Toggle
                title="Photo"
                note="Only where you have one"
                on={b.photo}
                onChange={(photo) => put({ photo })}
              />
            )}
            {!phone && (
              <Toggle
                title="Code to scan"
                note={
                  LIVE
                    ? "On guests’ badges, for the gate, sessions and stands"
                    : "For sessions, stands and swapping details"
                }
                on={b.code}
                onChange={(code) => put({ code })}
              />
            )}
            <Toggle
              title="Days they can come"
              on={b.days}
              onChange={(days) => put({ days })}
            />
          </div>
          {!phone && b.size === "a6" && (
            <div className="grid gap-3">
              <span className="k-legend">On the back</span>
              <Pills
                label="On the back"
                value={b.back}
                onPick={(back) => {
                  put({ back });
                  setSide("back");
                }}
                items={[
                  { id: "programme", name: "Programme" },
                  { id: "map", name: "Venue map" },
                  { id: "blank", name: "Just the name" },
                ]}
              />
            </div>
          )}
        </fieldset>
      </div>
      {!phone && (
        <Card title="Print">
          <div className="grid gap-5">
            <Pills
              label="Who to print for"
              value={which}
              onPick={(id) =>
                setWhich(
                  which.includes(id)
                    ? which.filter((x) => x !== id)
                    : [...which, id],
                )
              }
              items={BATCHES}
            />
            <p className="k-soft leading-relaxed">
              {all.length
                ? `${many(all.length, "badge")} on ${many(sheets, "sheet")} of A4${twoSides ? ", printed on both sides" : ""}. In name order, so they’re easy to hand out.`
                : "Choose who to print for."}
            </p>
            {askNames}
            <div className="k-acts">
              <Btn
                to={
                  all.length
                    ? eventPath(e.id, `badges/print?for=${which.join(",")}`)
                    : undefined
                }
                disabled={!all.length}
              >
                Open the print sheets
              </Btn>
            </div>
          </div>
        </Card>
      )}
    </Page>
  );
}
