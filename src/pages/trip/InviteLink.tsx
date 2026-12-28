import { Mail, MessageCircle, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useCopy } from "@/hooks/useCopy";
import { Notice } from "@/kit/kit";
import { formatWeekdayDate } from "@/components/format";
import { cn } from "@/lib/utils";
import type { Trip } from "@/types/trip";
import { INVITE_HOST, inviteEndsOn, inviteExpired, inviteUrl } from "./invite";

const times = (n: number) =>
  n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;

const whoCanJoin = (trip: Trip) =>
  trip.approveJoinRequests
    ? "People who open it ask to join, and you say yes or no."
    : "Anyone who opens it can join.";

/** What goes out with the link when it's shared from here. */
const shareText = (trip: Trip) =>
  `You’re invited to ${trip.name}! Tap to see the plan and RSVP: ${inviteUrl(trip)}`;

/**
 * The trip's invite link, with Copy and buttons to share it over WhatsApp,
 * a text or email from your own device. The code itself stays hidden, so
 * it isn't read off a shared screen.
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
      <div className="flex gap-2.5 max-sm:flex-col">
        <input
          readOnly
          aria-label="Invite link"
          value={`${INVITE_HOST}/••••••••`}
          className="o-input min-w-0 flex-1"
        />
        <Button className="shrink-0" onClick={() => copy(inviteUrl(trip))}>
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
      <span role="status" className="sr-only">
        {copied ? "Invite link copied" : ""}
      </span>
      {expired && endsOn && (
        <Notice tone="warn" title="This link has stopped working">
          It ran out on {formatWeekdayDate(endsOn)}, so anyone who opens it is
          told to ask you for a new one. Give it more time or reset it before
          you share it again.
        </Notice>
      )}
      <div className="flex gap-2 *:flex-auto *:px-3!">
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
