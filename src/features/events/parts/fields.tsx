/* The questions about an event, used when creating it and when editing it later. */
import { useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { Btn, Field, Pills, PickOne, Select, TextArea } from "@/kit/kit";
import { LIVE } from "@/config/env";
import { CURRENCY_NAMES } from "@/lib/format";
import { CURRENCIES } from "@/types/trip";
import { addDays, day, newId, sign, TODAY } from "../lib";
import {
  AGES,
  CITIES,
  COUNTRIES,
  FAR,
  KINDS,
  moneyOf,
  worldOf,
} from "../places";
import type { Person } from "../types";
import { PhotoPick } from "./bits";
import type { Bad, Known } from "./check";
import { PinMap } from "./PinMap";

interface Part {
  v: Known;
  set: (change: Partial<Known>) => void;
  bad?: Bad;
  /** People have already paid in this currency, so it can't change. */
  sold?: boolean;
}

export function BasicsFields({ v, set, bad = {} }: Part) {
  return (
    <>
      <Field
        label="Event name"
        value={v.name}
        maxLength={60}
        onChange={(x) => set({ name: x.target.value })}
        error={bad.name}
        placeholder="Soca Sunrise"
        autoComplete="off"
      />
      <Select
        label="What kind of event is it?"
        value={v.kind}
        onChange={(x) =>
          set({
            kind: x.target.value,
            mas: x.target.value === "Carnival" || v.mas,
          })
        }
      >
        {KINDS.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </Select>
      <TextArea
        label="Describe it in a line or two"
        value={v.blurb}
        maxLength={180}
        onChange={(x) => set({ blurb: x.target.value })}
        hint={`${180 - v.blurb.length} characters left. Say what makes it worth the taxi.`}
      />
      <div className="grid gap-3">
        <span className="k-legend">Cover photo</span>
        <PhotoPick value={v.cover} onPick={(cover) => set({ cover })} />
      </div>
    </>
  );
}

const split = (iso: string | null, time: string) => [
  iso?.slice(0, 10) ?? "",
  iso?.slice(11, 16) ?? time,
];
export function WhenFields({ v, set, bad = {} }: Part) {
  const [d1, t1] = split(v.start, "18:00");
  const [d2, t2] = split(v.end, "23:00");
  const start = (d: string, t: string) => {
    // Most events end the same day, or in the small hours of the next one. Moving the first day keeps the length.
    const last =
      d1 && d2 && d !== d1
        ? addDays(d2, Math.round((Date.parse(d) - Date.parse(d1)) / 864e5))
        : d2 || (t2 <= t ? addDays(d, 1) : d);
    set({ start: `${d}T${t}`, end: `${last}T${t2}` });
  };
  return (
    <>
      <div className="k-two items-start">
        <Field
          label="Starts"
          type="date"
          min={TODAY}
          value={d1}
          onChange={(x) => x.target.value && start(x.target.value, t1)}
          error={bad.start}
        />
        <Field
          label="Doors open"
          type="time"
          value={t1}
          onChange={(x) =>
            x.target.value &&
            (d1 ? start(d1, x.target.value) : set({ start: null }))
          }
          disabled={!d1}
        />
        <Field
          label="Ends"
          type="date"
          min={d1 || TODAY}
          value={d2}
          onChange={(x) =>
            x.target.value && set({ end: `${x.target.value}T${t2}` })
          }
          error={bad.end}
        />
        <Field
          label="Finishes"
          type="time"
          value={t2}
          onChange={(x) =>
            x.target.value && d2 && set({ end: `${d2}T${x.target.value}` })
          }
          disabled={!d2}
        />
      </div>
      {d1 && d2 && !bad.end && (
        <p className="k-soft text-[15px]">
          {d1 === d2 ? day(d1, true) : `${day(d1)} to ${day(d2, true)}`}. Times
          are local to the venue.
        </p>
      )}
    </>
  );
}

/** Every country in Africa and the Caribbean. Anything passed in goes last. */
export const Countries = ({ children }: { children?: ReactNode }) => (
  <>
    <option value="" disabled>
      Choose a country
    </option>
    <optgroup label="Africa">
      {Object.keys(COUNTRIES.detty).map((c) => (
        <option key={c}>{c}</option>
      ))}
    </optgroup>
    <optgroup label="The Caribbean">
      {Object.keys(COUNTRIES.mash).map((c) => (
        <option key={c}>{c}</option>
      ))}
    </optgroup>
    {children}
  </>
);

const ELSEWHERE = "Somewhere else";
export function WhereFields({ v, set, bad = {}, sold }: Part) {
  const [own, setOwn] = useState(
    () => !!v.city && !CITIES.some((c) => c.name === v.city),
  );
  // A place we don't know yet starts zoomed out, so there's land to drag to.
  const [far, setFar] = useState(false);
  const pick = (name: string) => {
    const c = CITIES.find((x) => x.name === name);
    setOwn(!c);
    setFar(!c);
    if (!c)
      return set({
        city: "",
        at: FAR[v.world],
        ...(LIVE && { country: "" }),
      });
    set({
      ...(LIVE && { country: c.country }),
      city: c.name,
      world: c.world,
      at: c.at,
      ...(!sold && { currency: c.currency }),
    });
  };
  return (
    <>
      <div className="k-two items-start">
        <Select
          label="City"
          value={own ? ELSEWHERE : v.city}
          onChange={(x) => pick(x.target.value)}
          error={own ? undefined : bad.city}
        >
          <option value="" disabled>
            Choose a city
          </option>
          <optgroup label="Africa">
            {CITIES.filter((c) => c.world === "detty").map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}, {c.country}
              </option>
            ))}
          </optgroup>
          <optgroup label="The Caribbean">
            {CITIES.filter((c) => c.world === "mash").map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}, {c.country}
              </option>
            ))}
          </optgroup>
          <option value={ELSEWHERE}>{ELSEWHERE}</option>
        </Select>
        {own && (
          <Field
            label="Which city or town?"
            value={v.city}
            maxLength={60}
            onChange={(x) => set({ city: x.target.value })}
            error={bad.city && "Type the city or town"}
            placeholder="Kigali"
            autoComplete="off"
          />
        )}
        {own && LIVE && (
          <Select
            label="Country"
            value={v.country ?? ""}
            onChange={(x) => {
              const country = x.target.value;
              const world = worldOf(country);
              set({
                ...(!sold && { currency: moneyOf(country) }),
                country,
                world,
                ...(far && { at: FAR[world] }),
              });
            }}
            error={bad.country}
          >
            <Countries />
          </Select>
        )}
        <Field
          label="Venue"
          value={v.venue}
          onChange={(x) => set({ venue: x.target.value })}
          error={bad.venue}
          placeholder="Poui Tree Grounds"
        />
      </div>
      {own && !LIVE && (
        <div className="grid gap-3">
          <span className="k-legend">Which side of BRDRS should show it?</span>
          <Pills
            label="Which side of BRDRS should show it?"
            value={v.world}
            onPick={(world) =>
              set({
                world,
                ...(far && { at: FAR[world] }),
              })
            }
            items={[
              { id: "detty", name: "Africa" },
              { id: "mash", name: "The Caribbean" },
            ]}
          />
        </div>
      )}
      <Select
        label="Prices are in"
        value={v.currency}
        onChange={(x) => set({ currency: x.target.value as Known["currency"] })}
        disabled={sold}
        hint={
          sold
            ? "Fixed now that people have paid"
            : `We set this from the ${LIVE && own ? "country" : "city"}. Change it if you sell in something else`
        }
      >
        {CURRENCIES.map((c) => (
          <option key={c} value={c}>
            {CURRENCY_NAMES[c]} ({sign(c)})
          </option>
        ))}
      </Select>
      <Field
        label="Address"
        value={v.address}
        onChange={(x) => set({ address: x.target.value })}
        placeholder="Street and area"
      />
      {(v.city || own) && (
        <div className="grid gap-3">
          <span className="k-legend">Put the pin on the entrance</span>
          <PinMap
            key={own ? ELSEWHERE : v.city}
            at={v.at}
            start={far ? 4 : undefined}
            onMove={(at) => set({ at })}
            label="Map of the venue"
          />
          <p className="k-soft text-[14px]">
            {far
              ? "Zoom in and drag the map until the pin sits where people should arrive."
              : "Drag the map until the pin sits where people should arrive."}{" "}
            Drivers use this, not the address.
          </p>
        </div>
      )}
    </>
  );
}

export function LineupFields({ v, set }: Part) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const add = () => {
    if (!name.trim()) return;
    const p: Person = {
      id: newId(),
      name: name.trim(),
      role: role.trim(),
      about: "",
      bill: v.people.length ? 2 : 1,
      state: "confirmed",
    };
    set({ people: [...v.people, p] });
    setName("");
    setRole("");
  };
  return (
    <>
      <form
        className="ev-addline"
        onSubmit={(x) => {
          x.preventDefault();
          add();
        }}
      >
        <Field
          label="Name"
          value={name}
          onChange={(x) => setName(x.target.value)}
          placeholder="Marva St Hill"
          autoComplete="off"
        />
        <Field
          label="What they do"
          value={role}
          onChange={(x) => setRole(x.target.value)}
          placeholder="Calypso and road marches"
          autoComplete="off"
        />
        <Btn kind="soft" type="submit" disabled={!name.trim()}>
          <Plus aria-hidden />
          Add
        </Btn>
      </form>
      {v.people.length > 0 && (
        <ul className="ev-names">
          {v.people.map((p) => (
            <li key={p.id}>
              <span>
                <b>{p.name}</b>
                {p.role && <small>{p.role}</small>}
              </span>
              <button
                type="button"
                className="k-x"
                aria-label={`Remove ${p.name}`}
                onClick={() =>
                  set({ people: v.people.filter((x) => x.id !== p.id) })
                }
              >
                <X aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export const AgeFields = ({ v, set }: Part) => (
  <>
    <PickOne
      label="Who can come?"
      items={AGES}
      value={v.age}
      onPick={(age) => set({ age })}
      cols
    />
    <TextArea
      label="Anything people should know at the door"
      value={v.ageNote}
      onChange={(x) => set({ ageNote: x.target.value })}
      placeholder="Bring photo ID. No ID, no entry."
      hint="Shown on the ticket and to door staff"
    />
  </>
);
