import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronDown, EllipsisVertical, Users } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { ProgressBar, type ProgressTone } from "@/components/ui/ProgressBar";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { RSVP_SECTION, tripPath } from "@/config/navigation";
import { useAction } from "@/hooks/useAction";
import { useCopy } from "@/hooks/useCopy";
import {
  daysUntil,
  formatMoney,
  formatShortDate,
  formatTimeAgo,
  formatWeekdayDate,
  plural,
} from "@/lib/format";
import {
  canChangeMoney,
  isUnanswered,
  memberOverdue,
  memberOwes,
  memberShare,
  reminderCandidates,
  tripStats,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import type { ReminderKind } from "@/services/trips";
import { useTrips } from "@/stores/trips-context";
import type {
  AssignableRole,
  Member,
  MemberRole,
  Rsvp,
  Trip,
} from "@/types/trip";
import { inviteUrl } from "./invite";
import { InviteDialog } from "./InviteDialog";
import { InviteLink } from "./InviteLink";
import { InviteLinkSettings } from "./InviteLinkSettings";
import { ReminderDialog } from "./ReminderDialog";
import { SentRemindersCard } from "./SentRemindersCard";
import { useTripOutlet } from "./trip-outlet";

const TABS = [
  { value: "all", label: "All" },
  { value: "going", label: "Going" },
  { value: "not-paid", label: "Not paid" },
  { value: "pending", label: "Pending" },
] as const;
type Tab = (typeof TABS)[number]["value"];

const ROLE_LABELS: Record<MemberRole, string> = {
  organizer: "Organizer",
  "co-organizer": "Co-organizer",
  member: "Member",
  invitee: "Invitee",
};
const ASSIGNABLE_ROLES: AssignableRole[] = ["co-organizer", "member"];

/** Nobody can change the organizer, and you can't change yourself. */
const isFixed = (member: Member) => member.isYou || member.role === "organizer";

const canChangeRoles = (trip: Trip) => trip.myRole === "organizer";

type RunAction = ReturnType<typeof useAction>["run"];

const RSVP_BADGE: Record<Rsvp, { label: string; tone: BadgeTone }> = {
  going: { label: "Going", tone: "success" },
  maybe: { label: "Maybe", tone: "warning" },
  pending: { label: "Pending", tone: "neutral" },
  declined: { label: "Not going", tone: "danger" },
};

/** Owes some of their share: anyone who hasn't declined, as the backend counts it. */
const isUnpaid = (trip: Trip, m: Member) => memberOwes(trip, m) > 0;

function matchesTab(trip: Trip, member: Member, tab: Tab) {
  if (tab === "going") return member.rsvp === "going";
  if (tab === "not-paid") return isUnpaid(trip, member);
  if (tab === "pending") return member.rsvp === "pending";
  return true;
}

function memberSubtitle(trip: Trip, member: Member) {
  if (member.payCurrency && member.payCurrency !== trip.currency) {
    return `Pays in ${member.payCurrency}`;
  }
  if (member.email) return member.email;
  if (member.phone) return member.phone;
  return "Joined with the invite link";
}

export const MembersPage = () => {
  const trip = useTripOutlet();
  const { setMemberRole } = useTrips();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<string[]>([]);
  /** The reminder dialog's kind and who it starts with; null while closed. */
  const [reminder, setReminder] = useState<{
    kind: ReminderKind;
    memberIds: string[];
  } | null>(null);
  /** Kept while the dialog closes, so its title doesn't change. */
  const [reminderKind, setReminderKind] = useState<ReminderKind>("payment");
  /** How the invite dialog asks for people; null while it's closed. */
  const [inviting, setInviting] = useState(false);
  const { pending, error, run } = useAction();
  /** What just happened, like "Invited 3 people"; shown for a few seconds. */
  const [notice, setNotice] = useState("");
  const invited = trip.members.filter((m) => !m.isYou);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const tab = (TABS.find((t) => t.value === params.get("tab"))?.value ??
    "all") as Tab;
  const query = (params.get("q") ?? "").trim().toLowerCase();

  const setTab = (next: Tab) =>
    setParams(
      (current) => {
        if (next === "all") current.delete("tab");
        else current.set("tab", next);
        return current;
      },
      { replace: true },
    );

  const visible = trip.members.filter(
    (m) =>
      matchesTab(trip, m, tab) &&
      (!query ||
        [m.name, m.email, m.phone].some((v) =>
          v?.toLowerCase().includes(query),
        )),
  );
  // Selection only counts rows that still exist.
  const selectedIds = selected.filter((id) =>
    trip.members.some((m) => m.id === id),
  );
  /** Opens the reminder dialog, for the selected people or everyone it's for. */
  const remind = (kind: ReminderKind, memberIds?: string[]) => {
    setReminderKind(kind);
    setReminder({
      kind,
      memberIds:
        memberIds ??
        (selectedIds.length
          ? selectedIds
          : reminderCandidates(trip, kind).map((m) => m.id)),
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Members & RSVP"
        description="Invite people, approve requests, manage roles and chase confirmations"
        actions={
          <>
            <span
              role="status"
              className={notice ? "text-sm text-green-700" : "sr-only"}
            >
              {notice}
            </span>
            <ReminderMenu trip={trip} selected={selectedIds} onPick={remind} />
            <Button onClick={() => setInviting(true)}>Invite people</Button>
          </>
        }
      />

      <FormAlert message={error} />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)_minmax(0,1fr)]">
        <InviteLinkCard trip={trip} onInvite={() => setInviting(true)} />
        <RsvpCard
          trip={trip}
          onRemind={() =>
            remind(
              "rsvp",
              reminderCandidates(trip, "rsvp").map((m) => m.id),
            )
          }
        />
        <JoinRequestsCard trip={trip} />
      </div>

      <InviteDialog
        trip={trip}
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={setNotice}
      />

      <ReminderDialog
        trip={trip}
        kind={reminder?.kind ?? reminderKind}
        open={reminder !== null}
        onOpenChange={(open) => !open && setReminder(null)}
        memberIds={reminder?.memberIds ?? []}
        onSent={(sentTo) =>
          setNotice(`Reminder sent to ${plural(sentTo, "member")}`)
        }
      />

      {invited.length === 0 ? (
        <NoOneInvited trip={trip} onInvite={() => setInviting(true)} />
      ) : (
        <section
          aria-label="Members"
          className="overflow-hidden rounded-xl border border-slate-200"
        >
          <div className="flex flex-wrap items-center gap-3 p-4">
            <SegmentedTabs
              label="Filter members"
              options={TABS}
              value={tab}
              onChange={(next) => {
                setTab(next);
                setSelected([]);
              }}
            />
            <div className="ml-auto flex flex-wrap items-center gap-3">
              {selectedIds.length > 0 && (
                <span className="text-sm text-slate-600">
                  {selectedIds.length} selected
                </span>
              )}
              <ReminderMenu
                trip={trip}
                selected={selectedIds}
                onPick={remind}
                needsSelection
              />
              <DropdownMenu>
                <DropdownMenuTrigger
                  asChild
                  disabled={
                    !selectedIds.length || !canChangeRoles(trip) || pending
                  }
                >
                  <Button
                    variant="outline"
                    title={
                      canChangeRoles(trip)
                        ? undefined
                        : "Only the organizer can change roles"
                    }
                  >
                    Change role <ChevronDown className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {ASSIGNABLE_ROLES.map((role) => (
                    <DropdownMenuItem
                      key={role}
                      onSelect={async () => {
                        const changed = await run(
                          () => setMemberRole(trip.id, selectedIds, role),
                          "We couldn't change every role. Try again.",
                        );
                        if (changed) setSelected([]);
                      }}
                    >
                      {ROLE_LABELS[role]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <MembersTable
            trip={trip}
            members={visible}
            selected={selectedIds}
            onSelectedChange={setSelected}
            onRemind={(id, kind) => remind(kind, [id])}
            busy={pending}
            run={run}
          />
        </section>
      )}

      {invited.length > 0 && <SentRemindersCard trip={trip} />}
    </div>
  );
};

const NoOneInvited = ({
  trip,
  onInvite,
}: {
  trip: Trip;
  onInvite: () => void;
}) => {
  const { copied, copy } = useCopy();
  return (
    <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-20 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
        <Users className="size-5" />
      </span>
      <h2 className="mt-4 font-semibold text-slate-900">
        No one's invited yet
      </h2>
      <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
        Share your invite link or invite people by email. You'll see RSVPs,
        roles and payments here.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button onClick={() => copy(inviteUrl(trip))}>
          {copied ? "Link copied" : "Copy invite link"}
        </Button>
        <Button variant="outline" onClick={onInvite}>
          Invite people
        </Button>
      </div>
    </section>
  );
};

const InviteLinkCard = ({
  trip,
  onInvite,
}: {
  trip: Trip;
  onInvite: () => void;
}) => (
  <SectionCard
    title="Invite link"
    action={
      <Badge tone={trip.approveJoinRequests ? "info" : "neutral"}>
        {trip.approveJoinRequests ? "Approval on" : "Anyone can join"}
      </Badge>
    }
  >
    <InviteLink trip={trip} />
    <InviteLinkSettings
      trip={trip}
      className="mt-4 border-t border-slate-200 pt-4"
    />
    <Button variant="outline" className="mt-3 w-full" onClick={onInvite}>
      Invite people directly
    </Button>
  </SectionCard>
);

const RsvpCard = ({ trip, onRemind }: { trip: Trip; onRemind: () => void }) => {
  const stats = tripStats(trip);
  const unanswered = reminderCandidates(trip, "rsvp").length;
  const days = trip.rsvpDeadline ? daysUntil(trip.rsvpDeadline) : null;
  const segments = [
    { key: "going", count: stats.going, label: "going", color: "bg-green-500" },
    { key: "maybe", count: stats.maybe, label: "maybe", color: "bg-amber-500" },
    {
      key: "pending",
      count: stats.pending,
      label: "pending",
      color: "bg-slate-500",
    },
  ];

  return (
    <SectionCard
      title="RSVP"
      action={
        <Link
          to={{
            pathname: tripPath(trip.id, "settings"),
            hash: RSVP_SECTION,
          }}
          className="text-sm font-medium text-blue-600 hover:underline"
        >
          Change deadline
        </Link>
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="text-slate-500">Deadline</span>
        <span className="text-slate-900">
          {trip.rsvpDeadline && days !== null
            ? `${formatWeekdayDate(trip.rsvpDeadline)} · ${
                days < 0
                  ? "closed"
                  : days === 0
                    ? "closes today"
                    : `${plural(days, "day")} left`
              }`
            : "Not set"}
        </span>
      </div>
      {stats.total <= 1 && (
        <div className="mt-2 flex justify-between text-sm">
          <span className="text-slate-500">Invited</span>
          <span className="text-slate-900">0</span>
        </div>
      )}
      <div
        aria-hidden
        className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-slate-100"
      >
        {stats.total > 0 &&
          segments.map((s) => (
            <div
              key={s.key}
              className={s.color}
              style={{ width: `${(s.count / stats.total) * 100}%` }}
            />
          ))}
      </div>
      <ul
        className={cn(
          "mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600",
          stats.total <= 1 && "hidden",
        )}
      >
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2 rounded-full", s.color)} />
            {s.count} {s.label}
          </li>
        ))}
      </ul>
      {unanswered > 0 && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRemind}
          className="mt-4 w-full"
        >
          Remind {plural(unanswered, "person", "people")} who haven't answered
        </Button>
      )}
    </SectionCard>
  );
};

/** "Send reminder", for payments or RSVPs. */
const ReminderMenu = ({
  trip,
  selected,
  onPick,
  needsSelection,
}: {
  trip: Trip;
  selected: string[];
  onPick: (kind: ReminderKind) => void;
  /** Only for the people selected in the table. */
  needsSelection?: boolean;
}) => {
  const owing = reminderCandidates(trip, "payment").length;
  const unanswered = reminderCandidates(trip, "rsvp").length;
  const some = selected.length > 0;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={needsSelection && !some}>
        <Button variant="outline">
          Send reminder <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-64">
        <DropdownMenuItem
          disabled={!some && !owing}
          onSelect={() => onPick("payment")}
        >
          {some
            ? "Payment reminder"
            : owing
              ? `Payment reminder · ${plural(owing, "person", "people")} owe`
              : "Payment reminder · nobody owes"}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!some && !unanswered}
          onSelect={() => onPick("rsvp")}
        >
          {some
            ? "RSVP reminder"
            : unanswered
              ? `RSVP reminder · ${plural(unanswered, "person", "people")} haven't answered`
              : "RSVP reminder · everyone answered"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const JoinRequestsCard = ({ trip }: { trip: Trip }) => {
  const { approveJoinRequest, denyJoinRequest } = useTrips();
  const { pending, error, run } = useAction();
  const requests = trip.joinRequests;
  return (
    <SectionCard
      title="Join requests"
      className="lg:col-span-2 xl:col-span-1"
      action={
        requests.length > 0 ? (
          <Badge tone="warning">{requests.length} waiting</Badge>
        ) : (
          <Badge>0</Badge>
        )
      }
    >
      {error && (
        <div className="mb-3">
          <FormAlert message={error} />
        </div>
      )}
      {requests.length ? (
        <ul className="flex flex-col gap-3">
          {requests.map((request) => (
            <li key={request.id} className="flex items-center gap-3">
              <Avatar name={request.name} single className="bg-slate-900" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] text-slate-900">
                  {request.name}
                </p>
                <p className="text-xs text-slate-500">
                  Asked {formatTimeAgo(request.requestedAt).toLowerCase()}
                  {request.message && ` · “${request.message}”`}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() =>
                  void run(
                    () => denyJoinRequest(trip.id, request.id),
                    `We couldn't deny ${request.name}'s request. Try again.`,
                  )
                }
                aria-label={`Deny ${request.name}`}
              >
                Deny
              </Button>
              <Button
                size="sm"
                disabled={pending}
                onClick={() =>
                  void run(
                    () => approveJoinRequest(trip.id, request.id),
                    `We couldn't approve ${request.name}. Try again.`,
                  )
                }
                aria-label={`Approve ${request.name}`}
              >
                Approve
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-3 text-center text-sm text-slate-500">
          No join requests yet
        </p>
      )}
    </SectionCard>
  );
};

const headCell =
  "px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500";

const checkboxClass =
  "size-4.5 cursor-pointer rounded border-slate-300 accent-blue-500 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500";

const MembersTable = ({
  trip,
  members,
  selected,
  onSelectedChange,
  onRemind,
  busy,
  run,
}: {
  trip: Trip;
  members: Member[];
  selected: string[];
  onSelectedChange: (ids: string[]) => void;
  onRemind: (memberId: string, kind: ReminderKind) => void;
  /** A change is being saved. */
  busy: boolean;
  run: RunAction;
}) => {
  const selectable = members.filter((m) => !isFixed(m));
  const allSelected =
    selectable.length > 0 && selectable.every((m) => selected.includes(m.id));
  const someSelected = selectable.some((m) => selected.includes(m.id));

  if (!members.length) {
    return (
      <div className="flex flex-col items-center gap-2 border-t border-slate-200 py-14 text-center">
        <Users className="size-5 text-slate-400" />
        <p className="text-sm font-medium text-slate-900">No members here</p>
        <p className="text-sm text-slate-500">
          Try another tab or clear the search.
        </p>
      </div>
    );
  }

  return (
    // Relative, so sr-only header labels scroll with the table instead of
    // widening the page.
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-215 border-t border-slate-200">
        <thead className="bg-slate-50">
          <tr className="border-b border-slate-200">
            <th scope="col" className="w-12 py-3 pl-4">
              <input
                type="checkbox"
                aria-label="Select all members"
                className={checkboxClass}
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someSelected && !allSelected;
                }}
                onChange={() =>
                  onSelectedChange(
                    allSelected ? [] : selectable.map((m) => m.id),
                  )
                }
              />
            </th>
            <th scope="col" className={headCell}>
              Member
            </th>
            <th scope="col" className={headCell}>
              Role
            </th>
            <th scope="col" className={headCell}>
              RSVP
            </th>
            <th scope="col" className={headCell}>
              Paid / share
            </th>
            <th scope="col" className={headCell}>
              Last active
            </th>
            <th scope="col" className="w-12">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {members.map((member) => (
            <MemberRow
              key={member.id}
              trip={trip}
              member={member}
              selected={selected.includes(member.id)}
              onRemind={(kind) => onRemind(member.id, kind)}
              busy={busy}
              run={run}
              onToggle={() =>
                onSelectedChange(
                  selected.includes(member.id)
                    ? selected.filter((id) => id !== member.id)
                    : [...selected, member.id],
                )
              }
            />
          ))}
        </tbody>
      </table>
    </div>
  );
};

const MemberRow = ({
  trip,
  member,
  selected,
  onToggle,
  onRemind,
  busy,
  run,
}: {
  trip: Trip;
  member: Member;
  selected: boolean;
  onToggle: () => void;
  onRemind: (kind: ReminderKind) => void;
  busy: boolean;
  run: RunAction;
}) => {
  const { setMemberRole } = useTrips();
  const fixed = isFixed(member);
  const share = memberShare(trip, member);
  const overdue = memberOverdue(trip, member) > 0;
  const rsvp = RSVP_BADGE[member.rsvp];
  const tone: ProgressTone =
    member.paid >= share ? "green" : overdue ? "red" : "blue";
  const name = member.isYou ? `${member.name} (you)` : member.name;

  return (
    <tr className={cn(selected && "bg-blue-50/40")}>
      <td className="py-3 pl-4">
        {!fixed && (
          <input
            type="checkbox"
            aria-label={`Select ${member.name}`}
            className={checkboxClass}
            checked={selected}
            onChange={onToggle}
          />
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Avatar
            name={member.name}
            single
            className={member.isYou ? "bg-blue-500" : undefined}
          />
          <div className="min-w-0">
            <p className="truncate text-[15px] text-slate-900">{name}</p>
            <p className="truncate text-xs text-slate-500">
              {memberSubtitle(trip, member)}
            </p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="relative inline-block">
          <select
            aria-label={`Role for ${member.name}`}
            value={member.role}
            disabled={fixed || busy || !canChangeRoles(trip)}
            title={
              canChangeRoles(trip)
                ? undefined
                : "Only the organizer can change roles"
            }
            onChange={(e) =>
              void run(
                () =>
                  setMemberRole(
                    trip.id,
                    [member.id],
                    e.target.value as AssignableRole,
                  ),
                `We couldn't change ${member.name}'s role. Try again.`,
              )
            }
            className="h-10 cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-800 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default"
          >
            {/* Shown while it's theirs, but can't be picked. */}
            {(member.role === "organizer" || member.role === "invitee") && (
              <option value={member.role} disabled>
                {ROLE_LABELS[member.role]}
              </option>
            )}
            {ASSIGNABLE_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
          />
        </div>
      </td>
      <td className="px-4 py-3">
        <Badge tone={rsvp.tone}>{rsvp.label}</Badge>
        {member.rsvpBy && isUnanswered(member) && (
          <p className="mt-1 text-xs text-slate-500">
            By {formatShortDate(member.rsvpBy)}
          </p>
        )}
      </td>
      <td className="px-4 py-3">
        {member.exempt ? (
          <span className="text-sm text-slate-500">Not required to pay</span>
        ) : (
          <div className="flex w-45 flex-col gap-1.5">
            <p className="text-sm tabular-nums text-slate-500">
              <span className="font-semibold text-slate-900">
                {formatMoney(member.paid, trip.currency)}
              </span>{" "}
              / {formatMoney(share, trip.currency)}
            </p>
            <ProgressBar
              value={share ? member.paid / share : 0}
              tone={tone}
              label={`${member.name} has paid`}
            />
            {member.roomShare > 0 && (
              <p className="text-xs tabular-nums text-slate-500">
                Room: {formatMoney(member.roomShare, trip.currency)}
              </p>
            )}
          </div>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">
        {formatTimeAgo(member.lastActiveAt)}
      </td>
      <td className="py-3 pr-3">
        <MemberMenu
          trip={trip}
          member={member}
          onRemind={onRemind}
          busy={busy}
          run={run}
        />
      </td>
    </tr>
  );
};

const MemberMenu = ({
  trip,
  member,
  onRemind,
  busy,
  run,
}: {
  trip: Trip;
  member: Member;
  onRemind: (kind: ReminderKind) => void;
  busy: boolean;
  run: RunAction;
}) => {
  const { setMemberRole, setMemberExempt, removeMember } = useTrips();
  const navigate = useNavigate();
  const [confirmRemove, setConfirmRemove] = useState(false);
  // The organizer's role can't change, nor can you change your own; the
  // organizer can still be excused from paying.
  const fixed = isFixed(member);
  const hasPaid = member.paid > 0;
  const documents = trip.documents.filter((d) => d.ownerId === member.id);
  const promoted = member.role === "co-organizer";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500">
          <EllipsisVertical className="size-4" />
          <span className="sr-only">Actions for {member.name}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          {!fixed && (
            <>
              <DropdownMenuItem
                disabled={busy || !canChangeRoles(trip)}
                onSelect={() =>
                  void run(
                    () =>
                      setMemberRole(
                        trip.id,
                        [member.id],
                        promoted ? "member" : "co-organizer",
                      ),
                    `We couldn't change ${member.name}'s role. Try again.`,
                  )
                }
              >
                {promoted ? "Make a member" : "Promote to co-organizer"}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!memberOwes(trip, member)}
                onSelect={() => onRemind("payment")}
              >
                Send payment reminder
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!isUnanswered(member)}
                onSelect={() => onRemind("rsvp")}
              >
                Ask to answer the RSVP
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem
            onSelect={() => navigate(tripPath(trip.id, "rooms"))}
          >
            Assign room
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={busy || !canChangeMoney(trip)}
            onSelect={() =>
              void run(
                () => setMemberExempt(trip.id, member.id, !member.exempt),
                `We couldn't change what ${member.name} pays. Try again.`,
              )
            }
          >
            {member.exempt ? "Require payment" : "Mark as not required to pay"}
          </DropdownMenuItem>
          {!fixed && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-red-600 data-highlighted:bg-red-50"
                onSelect={() => setConfirmRemove(true)}
              >
                Remove from trip
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <DialogPrimitive.Root
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-overlay-in" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-xl focus:outline-none">
            <DialogPrimitive.Title className="text-lg font-semibold text-slate-900">
              Remove {member.name}?
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-sm text-slate-500">
              {hasPaid
                ? `They've paid ${formatMoney(member.paid, trip.currency)} into the group wallet. Settle their balance before you remove them.`
                : `They'll lose access to ${trip.name}. Anyone still owing for a split with them, either way, has to settle it first.`}
            </DialogPrimitive.Description>
            {!hasPaid && documents.length > 0 && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                Their{" "}
                {documents.length === 1
                  ? "document"
                  : plural(documents.length, "document")}{" "}
                on the trip {documents.length === 1 ? "is" : "are"} deleted with
                them, files included.
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <DialogPrimitive.Close asChild>
                <Button variant="outline">Keep</Button>
              </DialogPrimitive.Close>
              <Button
                variant="destructive"
                disabled={hasPaid}
                isLoading={busy}
                onClick={async () => {
                  await run(
                    () => removeMember(trip.id, member.id),
                    `We couldn't remove ${member.name}. Try again.`,
                  );
                  // If it failed, the page says why.
                  setConfirmRemove(false);
                }}
              >
                Remove
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
};
