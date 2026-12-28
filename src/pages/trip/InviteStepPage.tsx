import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { plural } from "@/components/format";
import { toast } from "@/kit/toast";
import { tripPath } from "@/config/navigation";
import { TripStepper } from "@/pages/trips/TripStepper";
import { InviteForm } from "./InviteDialog";
import { InviteLink } from "./InviteLink";
import { useTripOutlet } from "./trip-outlet";

/** Step 3 of setting up a trip, right after it's created or published. */
export const InviteStepPage = () => {
  const trip = useTripOutlet();
  const navigate = useNavigate();
  /** Bumped after each send, so the form starts empty again. */
  const [sent, setSent] = useState(0);
  const added = trip.members.filter((m) => !m.isYou);

  // Nobody can join a draft, so it has to be finished first.
  if (trip.status === "draft") {
    return <Navigate to={tripPath(trip.id, "edit")} replace />;
  }

  return (
    <div className="k-page">
      <PageHeader
        title="Now, who’s coming?"
        description={`${trip.name} is live. Invite people now, or later from Members & RSVP.`}
        actions={
          <Button
            variant={added.length ? "primary" : "outline"}
            onClick={() => navigate(tripPath(trip.id))}
          >
            {added.length ? "Go to the trip" : "Skip for now"}
          </Button>
        }
      />

      <TripStepper current={3} />

      <div className="grid w-full items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <SectionCard title="Invite people by name">
          <InviteForm
            key={sent}
            trip={trip}
            onInvited={toast}
            onDone={() => setSent((n) => n + 1)}
          />
        </SectionCard>

        <div className="grid grid-cols-1 gap-5">
          <SectionCard
            title="Or share the link"
            note={
              trip.approveJoinRequests
                ? "People who open it ask to join, and you say yes or no."
                : "Anyone who opens it can join."
            }
          >
            <InviteLink trip={trip} />
          </SectionCard>
          {added.length > 0 && (
            <SectionCard
              title={`${plural(added.length, "person", "people")} added`}
            >
              <ul className="o-list -my-3">
                {added.map((member) => (
                  <li
                    key={member.id}
                    className="flex items-center gap-3.5 py-3"
                  >
                    <Avatar name={member.name} />
                    <span className="min-w-0">
                      <b className="block truncate font-semibold">
                        {member.name}
                      </b>
                      <small className="block truncate text-[14px] text-(--soft)">
                        {member.email ?? member.phone ?? "Joined with the link"}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
};
