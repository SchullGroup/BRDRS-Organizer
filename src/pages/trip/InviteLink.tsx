import { useState } from "react";
import { Mail, MessageCircle, MessageSquare } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useCopy } from "@/hooks/useCopy";
import { Notice } from "@/kit/kit";
import { formatWeekdayDate } from "@/components/format";
import { toast } from "@/kit/toast";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { showMistake } from "@/lib/showMistake";
import {
  cleanCode,
  inviteHost,
  inviteEndsOn,
  inviteExpired,
  inviteUrl,
} from "./invite";

const times = (n: number) =>
  n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;

const whoCanJoin = (trip: Trip) =>
  trip.approveJoinRequests
    ? "People who open it ask to join, and you say yes or no."
    : "Anyone who opens it can join.";

/** What goes out with the link when it's shared from here. */
const shareText = (trip: Trip) =>
  `You’re invited to ${trip.name}! Tap to see the plan and RSVP: ${inviteUrl(trip)}`;

/** The end of the link, in the organizer's own words. */
const EditLink = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { setInviteCode } = useTrips();
  const { pending, error, run } = useAction();
  const [code, setCode] = useState(trip.inviteCode);
  const [tried, setTried] = useState(false);
  const clean = code.replace(/-$/, "");
  const short = clean.length < 4;

  const save = async () => {
    setTried(true);
    showMistake();
    if (short) return;
    if (clean === trip.inviteCode) return onDone();
    const done = await run(
      () => setInviteCode(trip.id, clean),
      "We couldn’t change the link. Another trip may already have it, so try different words.",
    );
    if (done) {
      toast("Your link has changed");
      onDone();
    }
  };

  return (
    // Its own Enter and Escape: it can sit inside another form or a dialog.
    <div className="flex flex-col gap-3">
      <FormAlert message={error} />
      <Field
        label="Your link"
        hint="Letters, numbers and dashes. The old link stops working straight away."
        error={tried && short ? "Use at least 4 letters or numbers" : undefined}
      >
        {(control) => (
          <AffixInput
            {...control}
            autoFocus
            prefix={inviteHost(trip)}
            value={code}
            autoCapitalize="none"
            spellCheck={false}
            onChange={(typed) => setCode(cleanCode(typed))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void save();
              } else if (e.key === "Escape") {
                e.stopPropagation();
                onDone();
              }
            }}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2.5">
        <Button size="sm" isLoading={pending} onClick={() => void save()}>
          Save the link
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={onDone}>
          Keep the old one
        </Button>
      </div>
    </div>
  );
};

/**
 * The trip's invite link, with Copy, Change, and buttons to share it over
 * WhatsApp, a text or email from your own device.
 */
export const InviteLink = ({
  trip,
  label,
  className,
}: {
  trip: Trip;
  /** Shown above the link with who can join; leave out for none. */
  label?: string;
  className?: string;
}) => {
  const { copied, copy } = useCopy();
  const [editing, setEditing] = useState(false);
  const text = encodeURIComponent(shareText(trip));
  const subject = encodeURIComponent(`Join ${trip.name}`);
  const endsOn = inviteEndsOn(trip);
  const expired = inviteExpired(trip);

  return (
    <div className={cn("flex flex-col gap-3.5", className)}>
      {label && (
        <div>
          <p className="o-label">{label}</p>
          <p className="o-hint">{whoCanJoin(trip)}</p>
        </div>
      )}
      {editing ? (
        <EditLink trip={trip} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex flex-wrap gap-2.5">
          <input
            readOnly
            aria-label="Invite link"
            value={inviteHost(trip) + trip.inviteCode}
            onFocus={(e) => e.target.select()}
            className="o-input w-full"
          />
          <Button className="flex-auto" onClick={() => copy(inviteUrl(trip))}>
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button
            variant="outline"
            className="flex-auto"
            onClick={() => setEditing(true)}
          >
            Change it
          </Button>
        </div>
      )}
      <span role="status" className="sr-only">
        {copied ? "Invite link copied" : ""}
      </span>
      {trip.inviteStopped && (
        <Notice tone="warn" title="This link has been turned off">
          Anyone who opens it is told to ask you for a new one. Reset it to get
          one that works.
        </Notice>
      )}
      {!trip.inviteStopped && expired && endsOn && (
        <Notice tone="warn" title="This link has stopped working">
          It ran out on {formatWeekdayDate(endsOn)}, so anyone who opens it is
          told to ask you for a new one. Give it more time or reset it before
          you share it again.
        </Notice>
      )}
      <div className="flex gap-2 *:flex-auto *:px-3! max-[380px]:[&_svg]:hidden">
        <a
          href={`https://wa.me/?text=${text}`}
          target="_blank"
          rel="noopener noreferrer"
          className="k-btn soft sm"
        >
          <MessageCircle aria-hidden />
          WhatsApp
        </a>
        <a href={`sms:?&body=${text}`} className="k-btn soft sm">
          <MessageSquare aria-hidden />
          Text
        </a>
        <a
          href={`mailto:?subject=${subject}&body=${text}`}
          className="k-btn soft sm"
        >
          <Mail aria-hidden />
          Email
        </a>
      </div>
      {(trip.inviteOpens > 0 || (endsOn && !expired)) && (
        <p className="o-hint">
          {trip.inviteOpens > 0 && `Opened ${times(trip.inviteOpens)}. `}
          {endsOn &&
            !expired &&
            `Works until the end of ${formatWeekdayDate(endsOn)}.`}
        </p>
      )}
    </div>
  );
};
