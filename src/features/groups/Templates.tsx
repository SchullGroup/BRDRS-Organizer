import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Btn,
  Card,
  Confirm,
  Loading,
  Outcome,
  Page,
  RowLink,
  Timeline,
} from "@/kit/kit";
import { KitLink } from "@/kit/link";
import { toast } from "@/kit/toast";
import { addDays, today } from "./lib";
import { BasicsForm, Made, type Basics } from "./StartFrom";
import { formatDateRange, formatMoney } from "@/components/format";
import { useAction } from "@/hooks/useAction";
import { tripPhase } from "@/lib/trip-stats";
import { useTrips } from "@/stores/trips-context";
import { Failed } from "./Gate";
import { startFromTemplate } from "./start";
import { dropTemplate, saveTemplate, useTemplates } from "./store";
import "./groups.css";

export function Templates() {
  const [q] = useSearchParams(),
    { mine, all } = useTemplates(),
    ready = all.filter((t) => !t.mine),
    [big, ...rest] = ready,
    { trips } = useTrips(),
    past =
      q.get("show") === "empty"
        ? []
        : (trips ?? []).filter((t) => tripPhase(t) === "past");
  if (q.get("show") === "loading")
    return <Loading>Getting your templates</Loading>;
  return (
    <Page
      title="Start from something that works"
      intro="A template gives you a plan, payment dates and a checklist. You change the rest."
      back={{ to: "/trips", label: "My trips" }}
      actions={
        <Btn kind="soft" to="/trips/new">
          Start from nothing
        </Btn>
      }
    >
      {big && (
        <KitLink to={`/templates/${big.id}`} className="groups-lead">
          <img src={big.img} alt="" />
          <span>
            <b>{big.name}</b>
            <span>{big.note}</span>
          </span>
        </KitLink>
      )}
      <div className="k-two items-start">
        <Card title="Other ready-made trips">
          {rest.map((t) => (
            <RowLink
              key={t.id}
              to={`/templates/${t.id}`}
              img={t.img}
              title={t.name}
              note={`${t.people}, ${t.days.length} days planned`}
            />
          ))}
        </Card>
        <div className="grid gap-5">
          <Card title="Your own">
            {mine.length ? (
              mine.map((t) => (
                <RowLink
                  key={t.id}
                  to={`/templates/${t.id}`}
                  img={t.img}
                  title={t.name}
                  note={t.note}
                />
              ))
            ) : (
              <p className="k-soft">
                Nothing saved yet. When a trip goes well, save it as a template
                from its final accounts and it’ll be here.
              </p>
            )}
          </Card>
          <Card title="Trips you’ve already run">
            {past.length ? (
              past.map((t) => (
                <RowLink
                  key={t.id}
                  to={`/trips/${t.id}/copy`}
                  img={t.coverImageUrl}
                  title={t.name}
                  note={formatDateRange(t.startDate, t.endDate)}
                />
              ))
            ) : (
              <p className="k-soft">
                Once you’ve finished a trip you can copy it for the next one.
              </p>
            )}
          </Card>
        </div>
      </div>
    </Page>
  );
}

export function TemplateDetail() {
  const { templateId } = useParams(),
    { all } = useTemplates(),
    t = all.find((x) => x.id === templateId),
    [q] = useSearchParams(),
    go = useNavigate();
  const start = addDays(today(), 90),
    app = useTrips(),
    { pending, error, run } = useAction(),
    [made, setMade] = useState<Basics | null>(
      q.get("show") === "made" && t ? { name: t.name, start } : null,
    ),
    [gone, setGone] = useState(false);
  if (!t)
    return (
      <Outcome
        mood="lost"
        title="We couldn’t find that template"
        actions={<Btn to="/templates">See all templates</Btn>}
      >
        It may have been deleted.
      </Outcome>
    );
  const nights = Math.max(1, t.days.length - 1);
  if (made)
    return <Made b={made} nights={nights} again={() => setMade(null)} />;
  const remove = () => {
    dropTemplate(t.id);
    go("/templates");
    toast(`${t.name} deleted`, { label: "Undo", run: () => saveTemplate(t) });
  };
  return (
    <Page
      title={t.name}
      intro={t.note}
      back={{ to: "/templates", label: "Templates" }}
      actions={
        t.mine ? (
          <Btn kind="soft" onClick={() => setGone(true)}>
            Delete
          </Btn>
        ) : undefined
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <img
            src={t.img}
            alt=""
            className="h-56 w-full rounded-(--r-lg) object-cover sm:h-72"
          />
          <Card title="The plan">
            <Timeline
              items={t.days.map((d) => ({
                title: d.day,
                note: d.plans.join(". "),
              }))}
            />
          </Card>
        </div>
        <div className="grid gap-5">
          <Card
            title="Make it yours"
            note={`Works best for ${t.people}. Budget roughly ${formatMoney(t.each, t.currency ?? "USD")} each before flights.`}
          >
            <BasicsForm
              name={t.name}
              start={start}
              nights={nights}
              busy={pending}
              action="Start this trip"
              onMake={(b) =>
                void run(async () => {
                  const { id, missed } = await startFromTemplate(t, b, app);
                  if (missed)
                    toast(
                      "Some of the plan didn’t save. Add it to the draft yourself.",
                    );
                  setMade({ ...b, id });
                  scrollTo({ top: 0 });
                }, "We couldn’t start the trip. Try again.")
              }
            />
            <Failed>{error}</Failed>
          </Card>
          <Card title="When people pay">
            <ul className="grid gap-2.5">
              {t.payments.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </Card>
          <Card title="On the checklist">
            <ul className="grid gap-2.5">
              {t.jobs.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <Confirm
        open={gone}
        onClose={() => setGone(false)}
        danger
        title="Delete this template?"
        action="Delete it"
        onConfirm={remove}
      >
        Trips you’ve already made from it aren’t affected.
      </Confirm>
    </Page>
  );
}
