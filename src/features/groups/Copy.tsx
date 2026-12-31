import { useState } from "react";
import { Card, Notice, Page, Timeline, Toggle } from "@/kit/kit";
import { LIVE } from "@/config/env";
import { useAction } from "@/hooks/useAction";
import { useTrips } from "@/stores/trips-context";
import { Failed, TripGate, type TripProps } from "./Gate";
import { groupsService, type CopyPart } from "./service";
import {
  addDays,
  day,
  daysTo,
  going,
  nightsOf,
  some,
  span,
  today,
} from "./lib";
import { BasicsForm, Made, type Basics } from "./StartFrom";

export const Copy = () => (
  <TripGate draft>{(p) => <CopyPage key={p.at} {...p} />}</TripGate>
);

function CopyPage({ trip, path, show }: TripProps) {
  const nights = nightsOf(trip.start, trip.end),
    next = (() => {
      let d = addDays(trip.start, 364);
      while (daysTo(d) < 30) d = addDays(d, 364);
      return d;
    })();
  const [on, setOn] = useState<Record<CopyPart, boolean>>({
      plan: true,
      people: true,
      rooms: false,
      payments: true,
      docs: true,
      team: true,
    }),
    [start, setStart] = useState(next),
    { pending, error, run } = useAction(),
    { reloadTrips } = useTrips(),
    [made, setMade] = useState<Basics | null>(
      show === "made" ? { name: `${trip.name} again`, start: next } : null,
    );
  if (made)
    return (
      <Made
        b={made}
        nights={nights}
        people={on.people ? going(trip).length - 1 : 0}
        again={() => setMade(null)}
      />
    );
  const parts: [CopyPart, string, string][] = [
    [
      "plan",
      "The plan",
      "Every booking and activity, moved to the new dates. Nothing is booked yet.",
    ],
    [
      "people",
      "The people",
      `${some(going(trip).length - 1, "person", "people")}, to invite again. Their payments don’t come with them.`,
    ],
    [
      "payments",
      "The payment dates",
      "The same gaps before the trip as last time",
    ],
    ["rooms", "Who shared with who", "Best when the same people are coming"],
    [
      "docs",
      "The checklist",
      "Tasks only. People’s passports and tickets are never copied.",
    ],
    ["team", "Co-organisers", "They’ll be asked if they want to help again"],
  ];
  // Nothing to bring over, or nobody to bring it for.
  const shown = parts.filter(
    ([id]) =>
      !LIVE ||
      (id === "payments"
        ? trip.dates?.length
        : id === "team"
          ? on.people && trip.people.some((p) => p.role === "co")
          : true),
  );
  const dues = [
      ...new Set(
        (trip.dates ?? trip.people.flatMap((p) => p.dues)).map((d) => d.on),
      ),
    ]
      .sort()
      .slice(0, 3)
      .map((d) => addDays(start, daysTo(d) - daysTo(trip.start))),
    tight = on.payments && dues.some((d) => daysTo(d) < 1);
  return (
    <Page
      title={`Copy ${trip.name}`}
      intro={`${span(trip.start, trip.end)} in ${trip.place}. Keep what worked and change the dates.`}
      back={{ to: path(), label: trip.name }}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card title="What should we bring over?">
          <div className="k-opts">
            {shown.map(([id, title, note]) => (
              <Toggle
                key={id}
                title={title}
                note={note}
                on={on[id]}
                onChange={(v) => setOn({ ...on, [id]: v })}
              />
            ))}
          </div>
        </Card>
        <div className="grid gap-5">
          <Card title="The new trip">
            <BasicsForm
              name={`${trip.name} again`}
              start={next}
              nights={nights}
              busy={pending}
              action="Make the copy"
              onStart={setStart}
              onMake={(b) =>
                void run(async () => {
                  const include = shown
                    .map(([id]) => id)
                    .filter((id) => on[id]);
                  const { id } = await groupsService.copy(trip.id, {
                    ...b,
                    include,
                  });
                  void reloadTrips();
                  setMade({ ...b, id });
                  scrollTo({ top: 0 });
                }, "We couldn’t make the copy. Try again.")
              }
            />
            <Failed>{error}</Failed>
          </Card>
          {on.payments && start && dues.length > 0 && (
            <Card title="When people would pay">
              {tight ? (
                <Notice
                  tone="warn"
                  title="That’s too soon for the old payment dates"
                >
                  Some would already have passed, so we’ll leave them out. Set
                  new ones in the group wallet.
                </Notice>
              ) : (
                <Timeline
                  items={[
                    ...dues.map((d, i) => ({
                      title: day(d, true),
                      note:
                        i === 0
                          ? "First payment"
                          : i === dues.length - 1
                            ? "The rest"
                            : "Next payment",
                    })),
                    {
                      title: day(start, true),
                      note: "You all set off",
                      state: "now" as const,
                    },
                  ]}
                />
              )}
            </Card>
          )}
        </div>
      </div>
      <p className="k-soft">
        Today is {day(today())}. Prices may have changed since last time, so
        check them before you invite anyone.
      </p>
    </Page>
  );
}
