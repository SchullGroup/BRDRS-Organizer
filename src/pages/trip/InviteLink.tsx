import { Clock, Mail, MessageCircle, MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useCopy } from "@/hooks/useCopy";
import { formatWeekdayDate, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Trip } from "@/types/trip";
import { INVITE_HOST, inviteEndsOn, inviteExpired, inviteUrl } from "./invite";

/** What goes out with the link when it's shared from here. */
const shareText = (trip: Trip) =>
  `You're invited to ${trip.name}! Tap to see the plan and RSVP: ${inviteUrl(trip)}`;

const shareClass =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500";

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
  /** Shown above the link with the approval badge; leave out for none. */
  label?: string;
  className?: string;
}) => {
  const { copied, copy } = useCopy();
  const text = encodeURIComponent(shareText(trip));
  const subject = encodeURIComponent(`Join ${trip.name}`);
  const waiting = trip.joinRequests.length;
  const endsOn = inviteEndsOn(trip);
  const expired = inviteExpired(trip);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-slate-700">{label}</span>
          <Badge tone={trip.approveJoinRequests ? "info" : "neutral"}>
            {trip.approveJoinRequests ? "Approval on" : "Anyone can join"}
          </Badge>
        </div>
      )}
      <div className="flex gap-2">
        <input
          readOnly
          aria-label="Invite link"
          value={`${INVITE_HOST}/••••••••`}
          className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700"
        />
        <Button className="shrink-0" onClick={() => copy(inviteUrl(trip))}>
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
      <span role="status" className="sr-only">
        {copied ? "Invite link copied" : ""}
      </span>
      {expired && endsOn ? (
        <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          This link stopped working after {formatWeekdayDate(endsOn)}. People
          who open it are asked to get a new one from you. Change when it stops
          working, or reset it, before you share it again.
        </p>
      ) : (
        endsOn && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Clock aria-hidden className="size-3.5 shrink-0" />
            Works until the end of {formatWeekdayDate(endsOn)}
          </p>
        )
      )}
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`https://wa.me/?text=${text}`}
          target="_blank"
          rel="noopener noreferrer"
          className={shareClass}
        >
          <MessageCircle aria-hidden className="size-3.5" />
          WhatsApp
        </a>
        <a href={`sms:?&body=${text}`} className={shareClass}>
          <MessageSquare aria-hidden className="size-3.5" />
          SMS
        </a>
        <a
          href={`mailto:?subject=${subject}&body=${text}`}
          className={shareClass}
        >
          <Mail aria-hidden className="size-3.5" />
          Email
        </a>
        <span className="ml-auto text-xs text-slate-500">
          {trip.inviteOpens === 0 && waiting === 0
            ? trip.approveJoinRequests
              ? "People who open it ask to join, and you approve them"
              : "Anyone who opens it can join"
            : [
                `Opened ${plural(trip.inviteOpens, "time")}`,
                waiting > 0 &&
                  `${plural(waiting, "person", "people")} waiting for approval`,
              ]
                .filter(Boolean)
                .join(" · ")}
        </span>
      </div>
    </div>
  );
};
