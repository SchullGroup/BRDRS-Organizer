import { useState } from "react";
import {
  Btn,
  Card,
  Confirm,
  Notice,
  Page,
  PickOne,
  Stats,
  Status,
  Table,
  TextArea,
} from "@/kit/kit";
import { LIVE } from "@/config/env";
import { useAction } from "@/hooks/useAction";
import { toast } from "@/kit/toast";
import { downloadCsv } from "@/lib/csv";
import { Failed, MoneyOff, NotYours, TripGate, type TripProps } from "./Gate";
import { day, first, going, money, sharesBack, some, today } from "./lib";
import { RefundList } from "./RefundList";
import type { Cost, Person } from "./types";

export const CancelTrip = () => (
  <TripGate>
    {(p) =>
      p.trip.status === "cancelled" ? <Cancelled {...p} /> : <Form {...p} />
    }
  </TripGate>
);

function Form({ trip, path, co, does }: TripProps) {
  const [how, setHow] = useState<"part" | "even">("part"),
    [why, setWhy] = useState(""),
    [sure, setSure] = useState(false),
    { pending, error, run } = useAction();
  const c = trip.currency,
    r = sharesBack(trip, how === "even"),
    paidCosts = trip.costs.filter((x) => x.paid);
  if (co)
    return (
      <Page
        narrow
        title="Cancel the trip"
        back={{ to: path(), label: trip.name }}
      >
        <NotYours {...{ trip, path }} what="cancel this trip">
          Cancelling refunds everyone, so it’s left to the main organiser.
        </NotYours>
      </Page>
    );
  if (trip.status === "finished")
    return (
      <Page
        narrow
        title="Cancel the trip"
        back={{ to: path(), label: trip.name }}
      >
        <Notice
          title="This trip has already happened"
          actions={
            <Btn small to={path("finished")}>
              See the final accounts
            </Btn>
          }
        >
          It finished on {day(trip.end, true)}, so there’s nothing to cancel.
        </Notice>
      </Page>
    );
  const go = async () => {
    const done = await run(
      () => does.cancel({ evenly: how === "even", why: why.trim() }),
      "The trip is still on and nobody was told. Try again.",
    );
    setSure(false);
    if (!done) return;
    toast("Trip cancelled and everyone told");
    scrollTo({ top: 0 });
  };
  return (
    <Page
      title={`Cancel ${trip.name}?`}
      intro={
        r.paid
          ? "Here’s what everyone would get back if you cancelled today. Nothing happens until you confirm at the end."
          : "Nobody has paid anything yet, so there’s nothing to refund. We’ll just let everyone know."
      }
      back={{ to: path(), label: trip.name }}
    >
      {r.paid > 0 && (
        <Notice
          tone="info"
          title="Could you move it instead?"
          actions={
            <Btn small kind="soft" to={path("settings")}>
              Change the dates
            </Btn>
          }
        >
          Some places let you change dates for less than it costs to cancel.
        </Notice>
      )}
      {r.paid > 0 && (
        <Stats
          label="Money"
          items={[
            {
              label: "Paid in",
              value: money(r.paid, c),
              note: some(r.rows.length, "person", "people"),
            },
            {
              label: "Goes back to people",
              value: money(r.pot, c),
              tone: "good",
            },
            {
              label: "Can’t be recovered",
              value: money(r.lost, c),
              note: r.lost ? "Kept by places you’ve paid" : "Nothing is lost",
              tone: r.lost ? "bad" : "good",
            },
          ]}
        />
      )}
      {paidCosts.length > 0 && (
        <Card flush title="What each booking returns">
          <Table<Cost>
            label="Bookings"
            rows={paidCosts}
            keyOf={(x) => x.id}
            columns={[
              {
                head: "Booking",
                cell: (x) => (
                  <>
                    <b>{x.title}</b>
                    <small>{x.note}</small>
                  </>
                ),
              },
              { head: "Paid", end: true, cell: (x) => money(x.paid, c) },
              {
                head: "Comes back",
                end: true,
                cell: (x) => (
                  <b className={x.back ? undefined : "text-(--bad)"}>
                    {x.back ? money(x.back, c) : "Nothing"}
                  </b>
                ),
              },
            ]}
          />
        </Card>
      )}
      {r.lost > 0 && (
        <Card title="How should you share the loss?">
          <PickOne
            label="Share the loss"
            cols
            value={how}
            onPick={setHow}
            items={[
              {
                id: "part",
                title: "By how much each person paid",
                note: `Everyone gets ${Math.floor((r.pot / r.paid) * 100)}% back`,
              },
              {
                id: "even",
                title: "The same from everyone",
                note: "Up to what each person has paid",
              },
            ]}
          />
        </Card>
      )}
      {r.rows.length > 0 && (
        <Card flush title="What everyone gets back">
          <Table
            label="Refunds"
            rows={r.rows}
            keyOf={(x) => x.person.id}
            columns={[
              {
                head: "Name",
                cell: (x) => (
                  <b>
                    {x.person.you ? "You" : x.person.name}
                    {x.person.out && <small>Already dropped out</small>}
                  </b>
                ),
              },
              { head: "Paid", end: true, cell: (x) => money(x.person.paid, c) },
              {
                head: "Gets back",
                end: true,
                cell: (x) => <b>{money(x.back, c)}</b>,
              },
            ]}
          />
        </Card>
      )}
      <Card title="What should we tell everyone?">
        <TextArea
          label="Your message"
          rows={3}
          maxLength={300}
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          hint={
            r.paid
              ? "Goes to everyone with what they’ll get back and when."
              : "Goes to everyone who’s been invited."
          }
        />
      </Card>
      <Failed>{error}</Failed>
      <div className="flex flex-wrap gap-2.5">
        <Btn kind="danger" onClick={() => setSure(true)}>
          Cancel the trip
        </Btn>
        <Btn kind="soft" to={path()}>
          Keep the trip
        </Btn>
      </div>
      <Confirm
        danger
        open={sure}
        onClose={() => setSure(false)}
        busy={pending}
        onConfirm={() => void go()}
        title="Cancel for good?"
        action="Yes, cancel it"
      >
        {some(going(trip).length, "person", "people")} will be told straight
        away{r.pot ? `, and ${money(r.pot, c)} starts going back` : ""}. You
        can’t undo this.
        {LIVE &&
          !!trip.cash &&
          ` ${money(trip.cash, c)} was paid to you by hand. We’ll show you who to give it back to.`}
      </Confirm>
    </Page>
  );
}

function Cancelled({ trip, path, does, co, blind }: TripProps) {
  const c = trip.currency,
    back = trip.people.filter((p) => p.refund),
    total = back.reduce((n, p) => n + (p.refund?.amount ?? 0), 0),
    stuck = back.filter((p) => p.refund?.state === "stuck"),
    left = trip.refunds?.some((r) => r.state !== "sent"),
    [asked, setAsked] = useState(false);
  // TODO(copy): how long refunds take, from the payment provider.
  return (
    <Page
      title="This trip is cancelled"
      intro={
        trip.cancelled?.why
          ? `“${trip.cancelled.why}”`
          : `Everyone was told on ${day(trip.cancelled?.on ?? today())}.`
      }
      back={{ to: "/trips", label: "My trips" }}
      actions={
        <Btn to={path("copy").split("?")[0]}>Copy it for another time</Btn>
      }
    >
      {blind ? (
        <MoneyOff
          boss={trip.people.find((p) => p.role === "organiser")?.name}
          to={path("messages")}
        >
          Everyone who paid gets their refund from BRDRS.
        </MoneyOff>
      ) : (
        <>
          {(trip.refunds ? [] : stuck).map((p) => (
            <Notice
              key={p.id}
              tone="bad"
              title={`${first(p)}’s refund didn’t go through`}
              actions={
                <Btn
                  small
                  disabled={asked}
                  onClick={() => {
                    setAsked(true);
                    does
                      .remind([
                        {
                          id: p.id,
                          text: `Hi ${first(p)}, your refund for ${trip.name} didn’t go through. Send us new account details and we’ll try again.`,
                        },
                      ])
                      .then(
                        () =>
                          toast(`${first(p)} has been asked for new details`),
                        () => {
                          setAsked(false);
                          toast("We couldn’t ask them. Try again.");
                        },
                      );
                  }}
                >
                  {asked ? "Asked for new details" : "Ask for new details"}
                </Btn>
              }
            >
              Their bank turned it down because the card is closed. The{" "}
              {money(p.refund?.amount ?? 0, c)} is safe in the group wallet.
            </Notice>
          ))}
          <Stats
            label="Refunds"
            items={[
              {
                label: "Going back",
                value: money(total, c),
                note: some(back.length, "person", "people"),
              },
              {
                label: "Cancelled on",
                value: day(trip.cancelled?.on ?? today()),
              },
              trip.refunds
                ? {
                    label: "Sent",
                    value: money(
                      trip.refunds
                        .filter((r) => r.state === "sent")
                        .reduce((n, r) => n + r.amount, 0),
                      c,
                    ),
                    note: left
                      ? "The rest is on its way, or needs you"
                      : "Nothing left to send",
                  }
                : {
                    label: "Usually arrives",
                    value: "3 to 7 days",
                    note: "Depends on each person’s bank",
                  },
            ]}
          />
          <Card flush title="Refunds">
            {trip.refunds?.length ? (
              <RefundList {...{ trip, does, co }} refunds={trip.refunds} />
            ) : back.length ? (
              <Table<Person>
                label="Refunds"
                rows={back}
                keyOf={(p) => p.id}
                columns={[
                  {
                    head: "Name",
                    cell: (p) => <b>{p.you ? "You" : p.name}</b>,
                  },
                  { head: "Paid", end: true, cell: (p) => money(p.paid, c) },
                  {
                    head: "Going back",
                    end: true,
                    cell: (p) => <b>{money(p.refund?.amount ?? 0, c)}</b>,
                  },
                  {
                    head: "Status",
                    end: true,
                    cell: (p) =>
                      p.refund?.state === "stuck" ? (
                        <Status tone="bad">Needs new details</Status>
                      ) : (
                        <Status tone="info">On its way</Status>
                      ),
                  },
                ]}
              />
            ) : (
              <p className="k-soft px-6 pb-6">
                Nobody had paid anything, so there was nothing to refund.
              </p>
            )}
          </Card>
        </>
      )}
      <p className="k-soft">
        You can still read the plan, messages and documents.{" "}
        {!blind && (
          <button
            type="button"
            className="k-link tap"
            onClick={() => {
              downloadCsv(`${trip.id}-refunds.csv`, [
                ["Name", `Paid (${c})`, `Going back (${c})`],
                ...back.map((p) => [p.name, p.paid, p.refund?.amount ?? 0]),
              ]);
              toast("Refund list downloaded");
            }}
          >
            Download the refund list
          </button>
        )}
      </p>
    </Page>
  );
}
