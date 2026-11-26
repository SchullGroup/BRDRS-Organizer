import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { tripPath } from "@/config/navigation";
import { useCopy } from "@/hooks/useCopy";
import { TripStepper } from "@/pages/trips/TripStepper";
import type { InviteBy } from "@/services/trips";
import { INVITE_HOST, inviteUrl } from "./invite";
import { InviteForm } from "./InviteDialog";
import { useTripOutlet } from "./trip-outlet";

const INVITE_BY = [
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone number" },
] as const satisfies readonly { value: InviteBy; label: string }[];

const INVITE_BY_HINT: Record<InviteBy, string> = {
  email: "They'll get an email with a link to RSVP.",
  // The backend can't send texts yet.
  phone:
    "We can't text people yet, so send them the invite link too so they can RSVP.",
};

/** Step 3 of setting up a trip, right after it's created or published. */
export const InviteStepPage = () => {
  const trip = useTripOutlet();
  const navigate = useNavigate();
  const { copied, copy } = useCopy();
  const [by, setBy] = useState<InviteBy>("email");
  /** Bumped after each send, so the form starts empty again. */
  const [sent, setSent] = useState(0);
  const [notice, setNotice] = useState("");
  const added = trip.members.filter((m) => !m.isYou);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Nobody can join a draft, so it has to be finished first.
  if (trip.status === "draft") {
    return <Navigate to={tripPath(trip.id, "edit")} replace />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Invite people"
        description={`${trip.name} is live. Invite people now, or later from Members & RSVP.`}
        actions={
          <Button onClick={() => navigate(tripPath(trip.id))}>
            {added.length ? "Finish" : "Skip for now"}
          </Button>
        }
      />

      <TripStepper current={3} />

      <div className="grid w-full max-w-5xl items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <SectionCard
          title="Share the invite link"
          action={
            <Badge tone={trip.approveJoinRequests ? "info" : "neutral"}>
              {trip.approveJoinRequests ? "Approval on" : "Anyone can join"}
            </Badge>
          }
        >
          <div className="flex gap-2">
            <input
              readOnly
              aria-label="Invite link"
              value={`${INVITE_HOST}/••••••••`}
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700"
            />
            <Button className="shrink-0" onClick={() => copy(inviteUrl(trip))}>
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <span role="status" className="sr-only">
            {copied ? "Invite link copied" : ""}
          </span>
          <p className="mt-2 text-xs text-slate-500">
            {trip.approveJoinRequests
              ? "Share it in your group chat. People who open it ask to join and you approve them."
              : "Share it in your group chat. Anyone who opens it can join."}
          </p>
        </SectionCard>

        <SectionCard title="Add people">
          <SegmentedTabs
            label="Add people by"
            options={INVITE_BY}
            value={by}
            onChange={setBy}
          />
          <p className="mt-2 text-xs text-slate-500">{INVITE_BY_HINT[by]}</p>
          <InviteForm
            key={`${by}-${sent}`}
            trip={trip}
            by={by}
            onInvited={setNotice}
            onDone={() => setSent((n) => n + 1)}
          />
          <p
            role="status"
            className={notice ? "mt-3 text-sm text-green-700" : "sr-only"}
          >
            {notice}
          </p>
        </SectionCard>
      </div>

      {added.length > 0 && (
        <SectionCard
          title={`Added so far · ${added.length}`}
          className="w-full max-w-5xl"
        >
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {added.map((member) => (
              <li key={member.id} className="flex items-center gap-3">
                <Avatar name={member.name} single />
                <div className="min-w-0">
                  <p className="truncate text-[15px] text-slate-900">
                    {member.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {member.email ?? member.phone ?? "Joined with the link"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
};
