import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronDown, EllipsisVertical, Users } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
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
import { tripPath } from "@/config/navigation";
import { useCopy } from "@/hooks/useCopy";
import {
  daysUntil,
  formatNaira,
  formatTimeAgo,
  formatWeekdayDate,
  plural,
} from "@/lib/format";
import {
  memberOverdue,
  memberOwes,
  memberShare,
  tripStats,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Member, MemberRole, Rsvp, Trip } from "@/types/trip";
import { INVITE_HOST, inviteUrl } from "./invite";
import { PaymentReminderDialog } from "./PaymentReminderDialog";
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
/** Roles an organizer can hand out; there is one organizer. */
const ASSIGNABLE_ROLES: MemberRole[] = ["co-organizer", "member", "invitee"];

const RSVP_BADGE: Record<Rsvp, { label: string; tone: BadgeTone }> = {
  going: { label: "Going", tone: "success" },
  maybe: { label: "Maybe", tone: "warning" },
  pending: { label: "Pending", tone: "neutral" },
  declined: { label: "Not going", tone: "danger" },
};

const isUnpaid = (trip: Trip, m: Member) =>
  m.rsvp === "going" && m.paid < memberShare(trip, m);

function matchesTab(trip: Trip, member: Member, tab: Tab) {
  if (tab === "going") return member.rsvp === "going";
  if (tab === "not-paid") return isUnpaid(trip, member);
  if (tab === "pending") return member.rsvp === "pending";
  return true;
}

function memberSubtitle(member: Member) {
  if (member.payCurrency && member.payCurrency !== "NGN") {
    return `Pays in ${member.payCurrency}`;
  }
  if (member.email) return member.email;
  if (member.phone) return "Invited by SMS";
  return "Joined with the invite link";
}

export const MembersPage = () => {
  const trip = useTripOutlet();
  const { setMemberRole } = useTrips();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<string[]>([]);
  /** Who the reminder dialog starts with; null while it's closed. */
  const [reminderFor, setReminderFor] = useState<string[] | null>(null);
  const invited = trip.members.filter((m) => !m.isYou);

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
  const owing = invited.filter((m) => memberOwes(trip, m) > 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Members & RSVP"
        description="Invite people, approve requests, manage roles and chase confirmations"
        actions={
          <>
            <Button
              variant="outline"
              disabled={!owing.length && !selectedIds.length}
              title={
                owing.length || selectedIds.length
                  ? undefined
                  : "Nobody owes anything right now"
              }
              onClick={() =>
                setReminderFor(
                  selectedIds.length ? selectedIds : owing.map((m) => m.id),
                )
              }
            >
              Send reminder
            </Button>
            <Button>Invite people</Button>
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)_minmax(0,1fr)]">
        <InviteLinkCard trip={trip} />
        <RsvpCard trip={trip} />
        <JoinRequestsCard trip={trip} />
      </div>

      <PaymentReminderDialog
        trip={trip}
        open={reminderFor !== null}
        onOpenChange={(open) => !open && setReminderFor(null)}
        memberIds={reminderFor ?? []}
      />

      {invited.length === 0 ? (
        <NoOneInvited trip={trip} />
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
              <Button
                variant="outline"
                disabled={!selectedIds.length}
                onClick={() => setReminderFor(selectedIds)}
              >
                Send reminder
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild disabled={!selectedIds.length}>
                  <Button variant="outline">
                    Change role <ChevronDown className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {ASSIGNABLE_ROLES.map((role) => (
                    <DropdownMenuItem
                      key={role}
                      onSelect={() => {
                        setMemberRole(trip.id, selectedIds, role);
                        setSelected([]);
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
            onRemind={(id) => setReminderFor([id])}
          />
        </section>
      )}
    </div>
  );
};

const NoOneInvited = ({ trip }: { trip: Trip }) => {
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
        Share your invite link or add people from your contacts. You'll see
        RSVPs, roles and payments here.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button onClick={() => copy(inviteUrl(trip))}>
          {copied ? "Link copied" : "Copy invite link"}
        </Button>
        <Button variant="outline">Add from contacts</Button>
      </div>
    </section>
  );
};

const InviteLinkCard = ({ trip }: { trip: Trip }) => {
  const { copied, copy } = useCopy();
  const waiting = trip.joinRequests.length;
  return (
    <SectionCard
      title="Invite link"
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
        {trip.inviteOpens === 0 && waiting === 0 ? (
          trip.approveJoinRequests ? (
            "Share it in your group chat. People who open it ask to join and you approve them."
          ) : (
            "Share it in your group chat. Anyone who opens it can join."
          )
        ) : (
          <>
            Opened {plural(trip.inviteOpens, "time")}
            {waiting > 0 &&
              ` · ${plural(waiting, "person", "people")} waiting for approval`}
          </>
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" className="flex-1 whitespace-nowrap">
          Add from contacts
        </Button>
        <Button variant="outline" className="flex-1 whitespace-nowrap">
          Invite by email or SMS
        </Button>
      </div>
    </SectionCard>
  );
};

const RsvpCard = ({ trip }: { trip: Trip }) => {
  const stats = tripStats(trip);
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
          to={tripPath(trip.id, "settings")}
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
    </SectionCard>
  );
};

const JoinRequestsCard = ({ trip }: { trip: Trip }) => {
  const { approveJoinRequest, denyJoinRequest } = useTrips();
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
                  {request.source} · asked {formatTimeAgo(request.requestedAt)}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => denyJoinRequest(trip.id, request.id)}
                aria-label={`Deny ${request.name}`}
              >
                Deny
              </Button>
              <Button
                size="sm"
                onClick={() => approveJoinRequest(trip.id, request.id)}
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
}: {
  trip: Trip;
  members: Member[];
  selected: string[];
  onSelectedChange: (ids: string[]) => void;
  onRemind: (memberId: string) => void;
}) => {
  const selectable = members.filter((m) => !m.isYou);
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
              onRemind={() => onRemind(member.id)}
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
}: {
  trip: Trip;
  member: Member;
  selected: boolean;
  onToggle: () => void;
  onRemind: () => void;
}) => {
  const { setMemberRole } = useTrips();
  const share = memberShare(trip, member);
  const overdue = memberOverdue(trip, member) > 0;
  const rsvp = RSVP_BADGE[member.rsvp];
  const tone: ProgressTone =
    member.paid >= share ? "green" : overdue ? "red" : "blue";
  const name = member.isYou ? `${member.name} (you)` : member.name;

  return (
    <tr className={cn(selected && "bg-blue-50/40")}>
      <td className="py-3 pl-4">
        {!member.isYou && (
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
              {memberSubtitle(member)}
            </p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="relative inline-block">
          <select
            aria-label={`Role for ${member.name}`}
            value={member.role}
            disabled={member.isYou}
            onChange={(e) =>
              setMemberRole(trip.id, [member.id], e.target.value as MemberRole)
            }
            className="h-10 cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-800 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default"
          >
            {member.isYou ? (
              <option value="organizer">{ROLE_LABELS.organizer}</option>
            ) : (
              ASSIGNABLE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))
            )}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
          />
        </div>
      </td>
      <td className="px-4 py-3">
        <Badge tone={rsvp.tone}>{rsvp.label}</Badge>
      </td>
      <td className="px-4 py-3">
        {member.exempt ? (
          <span className="text-sm text-slate-500">Not required to pay</span>
        ) : (
          <div className="flex w-45 flex-col gap-1.5">
            <p className="text-sm tabular-nums text-slate-500">
              <span className="font-semibold text-slate-900">
                {formatNaira(member.paid)}
              </span>{" "}
              / {formatNaira(share)}
            </p>
            <ProgressBar
              value={share ? member.paid / share : 0}
              tone={tone}
              label={`${member.name} has paid`}
            />
          </div>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">
        {formatTimeAgo(member.lastActiveAt)}
      </td>
      <td className="py-3 pr-3">
        {!member.isYou && (
          <MemberMenu trip={trip} member={member} onRemind={onRemind} />
        )}
      </td>
    </tr>
  );
};

const MemberMenu = ({
  trip,
  member,
  onRemind,
}: {
  trip: Trip;
  member: Member;
  onRemind: () => void;
}) => {
  const { setMemberRole, setMemberExempt, removeMember } = useTrips();
  const navigate = useNavigate();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const promoted = member.role === "co-organizer";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500">
          <EllipsisVertical className="size-4" />
          <span className="sr-only">Actions for {member.name}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuItem
            onSelect={() =>
              setMemberRole(
                trip.id,
                [member.id],
                promoted ? "member" : "co-organizer",
              )
            }
          >
            {promoted ? "Make a member" : "Promote to co-organizer"}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={member.exempt || member.paid >= memberShare(trip, member)}
            onSelect={onRemind}
          >
            Send payment reminder
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => navigate(tripPath(trip.id, "rooms"))}
          >
            Assign room
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => setMemberExempt(trip.id, member.id, !member.exempt)}
          >
            {member.exempt ? "Require payment" : "Mark as not required to pay"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-red-600 data-highlighted:bg-red-50"
            onSelect={() => setConfirmRemove(true)}
          >
            Remove from trip
          </DropdownMenuItem>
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
              They'll lose access to {trip.name}.
              {member.paid > 0 &&
                ` The ${formatNaira(member.paid)} they've paid stays in the group wallet until you settle up.`}
            </DialogPrimitive.Description>
            <div className="mt-6 flex justify-end gap-3">
              <DialogPrimitive.Close asChild>
                <Button variant="outline">Keep</Button>
              </DialogPrimitive.Close>
              <Button
                variant="destructive"
                onClick={() => {
                  removeMember(trip.id, member.id);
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
