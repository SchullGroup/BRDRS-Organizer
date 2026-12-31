import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, EllipsisVertical } from "lucide-react";
import { Empty, Notice } from "@/kit/kit";
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { textLinkClass } from "@/components/ui/link-styles";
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
import {
  daysUntil,
  firstName,
  formatMoney,
  formatShortDate,
  formatTimeAgo,
  formatWeekdayDate,
  plural,
  ROLE_LABELS,
  shortName,
} from "@/components/format";
import {
  canChangeMoney,
  isUnanswered,
  STANDING_LABELS,
  stillOwes,
  memberShare,
  reminderCandidates,
  tripStats,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { tripsService, type ReminderKind } from "@/services/trips";
import { useTrips } from "@/stores/trips-context";
import type { AssignableRole, Member, Rsvp, Trip } from "@/types/trip";
import { InviteDialog } from "./InviteDialog";
import { InviteLink } from "./InviteLink";
import { InviteLinkSettings } from "./InviteLinkSettings";
import { isLate } from "./late";
import { ReminderDialog } from "./ReminderDialog";
import { SentRemindersCard } from "./SentRemindersCard";
import { useTripOutlet } from "./trip-outlet";

const TABS = [
  { value: "all", label: "Everyone" },
  { value: "going", label: "Going" },
  { value: "not-paid", label: "Still owe" },
  { value: "pending", label: "No answer yet" },
] as const;
type Tab = (typeof TABS)[number]["value"];

const ASSIGNABLE_ROLES: AssignableRole[] = ["co-organizer", "member"];

/** Nobody can change the organizer, and you can't change yourself. */
const isFixed = (member: Member) => member.isYou || member.role === "organizer";

const canChangeRoles = (trip: Trip) => trip.myRole === "organizer";

type RunAction = ReturnType<typeof useAction>["run"];

const RSVP_BADGE: Record<Rsvp, { label: string; tone: BadgeTone }> = {
  going: { label: "Going", tone: "success" },
  maybe: { label: "Maybe", tone: "warning" },
  pending: { label: "No answer yet", tone: "neutral" },
  declined: { label: "Not coming", tone: "danger" },
};

/** Owes some of their share: anyone who hasn't declined, as the backend counts it. */
const isUnpaid = stillOwes;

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
  const invited = trip.members.filter((m) => !m.isYou);
  const cancelled = LIVE && trip.status === "cancelled";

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
    <div className="k-page">
      <PageHeader
        title="Members & RSVP"
        description="Who’s in, who’s thinking about it and who still owes."
        actions={
          !cancelled && (
            <>
              <Button onClick={() => setInviting(true)}>Invite people</Button>
              <ReminderMenu
                trip={trip}
                selected={[]}
                onPick={(kind) =>
                  remind(
                    kind,
                    reminderCandidates(trip, kind).map((m) => m.id),
                  )
                }
              />
            </>
          )
        }
      />
      {cancelled && (
        <Notice title="This trip was cancelled">
          You can look back at who was coming. Nobody can join it now.
        </Notice>
      )}

      <FormAlert message={error} />

      {trip.joinRequests.length > 0 && <JoinRequestsCard trip={trip} />}

      {!cancelled && (
        <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-2">
          {invited.length > 0 && (
            <AnswersCard
              trip={trip}
              onRemind={() =>
                remind(
                  "rsvp",
                  reminderCandidates(trip, "rsvp").map((m) => m.id),
                )
              }
            />
          )}
          <SectionCard
            title="Invite link"
            className={cn(!invited.length && "xl:col-span-2")}
            note={
              trip.approveJoinRequests
                ? "People who open it ask to join, and you say yes or no."
                : "Anyone who opens it can join."
            }
          >
            <InviteLink trip={trip} />
            <InviteLinkSettings
              trip={trip}
              className="mt-6 border-t border-(--line) pt-5"
            />
          </SectionCard>
        </div>
      )}

      <InviteDialog
        trip={trip}
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={toast}
      />

      <ReminderDialog
        trip={trip}
        kind={reminder?.kind ?? reminderKind}
        open={reminder !== null}
        onOpenChange={(open) => !open && setReminder(null)}
        memberIds={reminder?.memberIds ?? []}
        onSent={(sentTo) =>
          toast(`Reminder sent to ${plural(sentTo, "person", "people")}`)
        }
      />

      {invited.length === 0 ? (
        <div className="k-card">
          <Empty
            mood="hello"
            title="Nobody’s invited yet"
            actions={
              <Button onClick={() => setInviting(true)}>Invite people</Button>
            }
          >
            Share the link above or invite people by email or phone. Their
            answers and payments show up here.
          </Empty>
        </div>
      ) : (
        <section aria-label="Members" className="k-card flush overflow-clip">
          <div
            className={cn(
              "flex min-h-19 flex-wrap items-center gap-3 px-5 py-4 sm:px-6",
              // What you can do with the people you've picked stays in reach down the list.
              selectedIds.length > 0 &&
                "sticky top-0 z-10 rounded-t-[inherit] bg-(--surface) shadow-[0_1px_0_var(--line)]",
            )}
          >
            {selectedIds.length === 0 ? (
              <SegmentedTabs
                label="Filter members"
                options={TABS}
                value={tab}
                onChange={(next) => {
                  setTab(next);
                  setSelected([]);
                }}
              />
            ) : (
              <>
                <b className="mr-auto font-semibold" role="status">
                  {plural(selectedIds.length, "person", "people")} picked
                </b>
                <ReminderMenu
                  trip={trip}
                  selected={selectedIds}
                  onPick={remind}
                  small
                />
                <DropdownMenu>
                  <DropdownMenuTrigger
                    asChild
                    disabled={!canChangeRoles(trip) || pending}
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      title={
                        canChangeRoles(trip)
                          ? undefined
                          : "Only the organiser can change roles"
                      }
                    >
                      Change role <ChevronDown aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {ASSIGNABLE_ROLES.map((role) => (
                      <DropdownMenuItem
                        key={role}
                        onSelect={async () => {
                          const changed = await run(
                            () => setMemberRole(trip.id, selectedIds, role),
                            "We couldn’t change every role. Try again.",
                          );
                          if (!changed) return;
                          setSelected([]);
                          toast("Roles changed");
                        }}
                      >
                        {ROLE_LABELS[role]}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected([])}
                >
                  Clear
                </Button>
              </>
            )}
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

/** How many said yes, in one bar. */
const AnswersCard = ({
  trip,
  onRemind,
}: {
  trip: Trip;
  onRemind: () => void;
}) => {
  const stats = tripStats(trip);
  const waiting = reminderCandidates(trip, "rsvp");
  const unanswered = waiting.length;
  const days = trip.rsvpDeadline ? daysUntil(trip.rsvpDeadline) : null;
  const declined = stats.total - stats.going - stats.maybe - stats.pending;
  const segments = [
    { count: stats.going, label: "going", color: "bg-(--good)" },
    { count: stats.maybe, label: "maybe", color: "bg-(--warn)" },
    { count: stats.pending, label: "no answer yet", color: "bg-(--faint)" },
    { count: declined, label: "not coming", color: "bg-(--bad)" },
  ].filter((s) => s.count > 0);

  return (
    <SectionCard
      title="Answers"
      className="flex flex-col"
      action={
        <Link
          to={{ pathname: tripPath(trip.id, "settings"), hash: RSVP_SECTION }}
          className={textLinkClass}
        >
          {trip.rsvpDeadline ? "Change the deadline" : "Set a deadline"}
        </Link>
      }
    >
      <p className="font-display text-[clamp(38px,4vw,54px)] leading-none font-extrabold tracking-[-0.045em] tabular-nums">
        {stats.going} of {stats.total}
      </p>
      <p className="mt-2.5 text-(--soft)">
        {stats.going === 1 ? "is coming" : "are coming"}.{" "}
        {trip.rsvpDeadline && days !== null
          ? days < 0
            ? `RSVPs closed on ${formatWeekdayDate(trip.rsvpDeadline)}.`
            : days === 0
              ? "RSVPs close today."
              : `RSVPs close on ${formatWeekdayDate(trip.rsvpDeadline)}.`
          : "There’s no RSVP deadline."}
      </p>
      <div aria-hidden className="mt-6 flex h-3 gap-1">
        {segments.map((s) => (
          <i
            key={s.label}
            className={cn("rounded-full", s.color)}
            style={{ flex: s.count }}
          />
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px] text-(--soft)">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn("size-2.5 rounded-full", s.color)}
            />
            {s.count} {s.label}
          </li>
        ))}
      </ul>
      {unanswered > 0 && (
        <>
          <ul className="o-list mt-6 border-t border-(--line)">
            {waiting.slice(0, 3).map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <Avatar name={m.name} />
                <span className="min-w-0 flex-1">
                  <b className="block truncate font-semibold">{m.name}</b>
                  <small className="block text-[14px] text-(--soft)">
                    {m.rsvp === "maybe" ? "Said maybe" : "Hasn’t answered"}
                  </small>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-3">
            <Button variant="outline" onClick={onRemind}>
              {unanswered === 1
                ? "Ask for an answer"
                : `Ask ${unanswered === 2 ? "both" : `all ${unanswered}`} for an answer`}
            </Button>
          </div>
        </>
      )}
    </SectionCard>
  );
};

/** "Send reminder", for payments or RSVPs. */
const ReminderMenu = ({
  trip,
  selected,
  onPick,
  small,
}: {
  trip: Trip;
  selected: string[];
  onPick: (kind: ReminderKind) => void;
  small?: boolean;
}) => {
  const owing = reminderCandidates(trip, "payment").length;
  const unanswered = reminderCandidates(trip, "rsvp").length;
  const some = selected.length > 0;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={small ? "sm" : "md"}>
          Send a reminder <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-72">
        <DropdownMenuItem
          disabled={!some && !owing}
          onSelect={() => onPick("payment")}
        >
          <span>
            <b className="block font-semibold">To pay</b>
            {!some && (
              <span className="block text-[14px] text-(--soft)">
                {owing
                  ? `${plural(owing, "person", "people")} still ${owing === 1 ? "owes" : "owe"}`
                  : "Nobody owes anything"}
              </span>
            )}
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!some && !unanswered}
          onSelect={() => onPick("rsvp")}
        >
          <span>
            <b className="block font-semibold">To answer the RSVP</b>
            {!some && (
              <span className="block text-[14px] text-(--soft)">
                {unanswered
                  ? `${plural(unanswered, "person", "people")} ${unanswered === 1 ? "hasn’t" : "haven’t"} answered`
                  : "Everyone has answered"}
              </span>
            )}
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** Only there while someone is waiting to be let in. */
const JoinRequestsCard = ({ trip }: { trip: Trip }) => {
  const { approveJoinRequest, denyJoinRequest } = useTrips();
  const { pending, error, run } = useAction();
  const requests = trip.joinRequests;
  return (
    <SectionCard
      title={
        requests.length === 1
          ? `${shortName(requests[0].name)} would like to come`
          : `${plural(requests.length, "person", "people")} would like to come`
      }
    >
      {error && (
        <div className="mb-3">
          <FormAlert message={error} />
        </div>
      )}
      <ul className="o-list -my-3">
        {requests.map((request) => (
          <li
            key={request.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3"
          >
            <Avatar name={request.name} className="size-12" />
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-semibold">{request.name}</p>
              <p className="text-[15px] text-(--soft)">
                {request.message
                  ? `“${request.message}”`
                  : `Asked ${formatTimeAgo(request.requestedAt).toLowerCase()}`}
              </p>
            </div>
            <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
              <Button
                size="sm"
                disabled={pending}
                onClick={async () => {
                  const done = await run(
                    () => approveJoinRequest(trip.id, request.id),
                    `We couldn’t let ${request.name} in. Try again.`,
                  );
                  if (done) toast(`${shortName(request.name)} is on the trip`);
                }}
                aria-label={`Let ${request.name} in`}
              >
                Let them in
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={async () => {
                  const done = await run(
                    () => denyJoinRequest(trip.id, request.id),
                    `We couldn’t turn down ${request.name}’s request. Try again.`,
                  );
                  if (done) toast("Request turned down");
                }}
                aria-label={`Turn down ${request.name}`}
              >
                Turn down
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
};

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
      <div className="border-t border-(--line)">
        <Empty title="Nobody here">
          Try another filter, or clear the search.
        </Empty>
      </div>
    );
  }

  return (
    // Relative, so sr-only header labels scroll with the table instead of
    // widening the page.
    <div className="k-scroll relative border-t border-(--line)">
      <table className="k-table stack min-[1400px]:min-w-215 min-[721px]:max-xl:text-[14px] min-[721px]:max-xl:[&_:is(th,td)]:px-2 min-[721px]:max-xl:[&_:is(th,td):first-child]:pl-5 min-[721px]:max-xl:[&_:is(th,td):last-child]:pr-4">
        <thead>
          <tr>
            <th scope="col">
              <span className="flex items-center gap-4">
                <input
                  type="checkbox"
                  aria-label="Pick everyone"
                  className="o-tick"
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
                Person
              </span>
            </th>
            <th scope="col">Answer</th>
            <th scope="col">Paid</th>
            <th scope="col">Role</th>
            <th scope="col" className="max-[1399px]:hidden">
              Last seen
            </th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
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
  const late = isLate(trip, member);
  const rsvp = RSVP_BADGE[member.rsvp];
  const tone: ProgressTone =
    member.paid >= share ? "green" : late ? "red" : "blue";

  return (
    <tr
      className={cn(
        "relative",
        selected && "bg-[color-mix(in_srgb,var(--tint)_42%,transparent)]",
      )}
    >
      <td>
        <div className="flex items-center gap-4 pr-12 min-[721px]:pr-0 min-[721px]:max-xl:gap-3">
          {fixed ? (
            <span aria-hidden className="size-6 shrink-0 max-[720px]:hidden" />
          ) : (
            <input
              type="checkbox"
              aria-label={`Pick ${member.name}`}
              className="o-tick"
              checked={selected}
              onChange={onToggle}
            />
          )}
          <Avatar
            name={member.name}
            className="size-11 min-[721px]:max-xl:hidden"
          />
          <div className="min-w-0 min-[721px]:max-xl:max-w-34">
            <b className="block truncate">
              {member.name}
              {member.isYou && " (you)"}
            </b>
            <small className="truncate">{memberSubtitle(trip, member)}</small>
          </div>
        </div>
      </td>
      <td data-label="Answer">
        <span>
          <Badge tone={rsvp.tone}>{rsvp.label}</Badge>
          {/* The last column has no room on a small laptop or tablet. */}
          <small className="mt-1.5 hidden whitespace-nowrap min-[721px]:max-[1399px]:block">
            {member.lastActiveAt
              ? `Seen ${formatTimeAgo(member.lastActiveAt).toLowerCase()}`
              : "Not seen yet"}
          </small>
          {member.rsvpBy && isUnanswered(member) && (
            <small className="mt-1">by {formatShortDate(member.rsvpBy)}</small>
          )}
        </span>
      </td>
      <td data-label="Paid">
        {member.exempt ? (
          <span className="text-(--soft)">Doesn’t pay</span>
        ) : member.rsvp === "declined" ? (
          // They owe nothing now, so there's no share to measure against.
          <span className="text-(--soft)">
            {member.paid > 0
              ? `Had paid ${formatMoney(member.paid, trip.currency)}`
              : "Nothing to pay"}
          </span>
        ) : member.standing ? (
          <Badge tone={STANDING_LABELS[member.standing].tone}>
            {STANDING_LABELS[member.standing].label}
          </Badge>
        ) : (
          <div className="flex w-42 flex-col gap-2 min-[721px]:max-xl:w-30">
            <p className="tabular-nums text-(--soft)">
              <b className="text-(--text)">
                {formatMoney(member.paid, trip.currency)}
              </b>{" "}
              of {formatMoney(share, trip.currency)}
            </p>
            <ProgressBar
              value={share ? member.paid / share : 0}
              tone={tone}
              label={`${member.name} has paid`}
            />
            {late ? (
              <small className="font-semibold text-(--bad)!">Late</small>
            ) : (
              member.roomShare > 0 && (
                <small className="tabular-nums">
                  {formatMoney(member.roomShare, trip.currency)} of it is their
                  room
                </small>
              )
            )}
          </div>
        )}
      </td>
      <td data-label="Role">
        {fixed || !canChangeRoles(trip) ? (
          ROLE_LABELS[member.role]
        ) : (
          <select
            aria-label={`Role for ${member.name}`}
            value={member.role}
            disabled={busy}
            onChange={async (e) => {
              const role = e.target.value as AssignableRole;
              const done = await run(
                () => setMemberRole(trip.id, [member.id], role),
                `We couldn’t change ${member.name}’s role. Try again.`,
              );
              if (done)
                toast(
                  `${shortName(member.name)} is now a ${ROLE_LABELS[role].toLowerCase()}`,
                );
            }}
            className="o-input small w-40 min-[721px]:max-xl:w-36 min-[721px]:max-xl:pr-8 min-[721px]:max-xl:pl-3"
          >
            {/* Shown while it's theirs, but can't be picked. */}
            {member.role === "invitee" && (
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
        )}
      </td>
      <td
        data-label="Last seen"
        className="whitespace-nowrap text-(--soft) min-[721px]:max-[1399px]:hidden"
      >
        {formatTimeAgo(member.lastActiveAt)}
      </td>
      <td className="max-[720px]:absolute! max-[720px]:top-3.5 max-[720px]:right-3.5">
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
  const hasPaid =
    member.paid > 0 || member.standing === "paid" || member.standing === "part";
  const documents = trip.documents.filter((d) => d.ownerId === member.id);
  const promoted = member.role === "co-organizer";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="o-icon">
          <EllipsisVertical aria-hidden />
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
                    `We couldn’t change ${member.name}’s role. Try again.`,
                  )
                }
              >
                {promoted ? "Make them a member" : "Make them a co-organiser"}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!stillOwes(trip, member)}
                onSelect={() => onRemind("payment")}
              >
                Remind them to pay
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!isUnanswered(member)}
                onSelect={() => onRemind("rsvp")}
              >
                Ask to answer the RSVP
              </DropdownMenuItem>
              {LIVE && member.rsvp === "pending" && (
                <DropdownMenuItem
                  disabled={busy || trip.status === "draft"}
                  onSelect={() =>
                    void run(async () => {
                      await tripsService.inviteAgain(trip.id, member.id);
                      toast(
                        `${firstName(member.name)} has been sent a new link`,
                      );
                    }, `We couldn’t send ${member.name} a new link. Try again.`)
                  }
                >
                  Send the invitation again
                </DropdownMenuItem>
              )}
            </>
          )}
          <DropdownMenuItem
            onSelect={() => navigate(tripPath(trip.id, "rooms"))}
          >
            Give them a room
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={busy || !canChangeMoney(trip)}
            onSelect={() =>
              void run(
                () => setMemberExempt(trip.id, member.id, !member.exempt),
                `We couldn’t change what ${member.name} pays. Try again.`,
              )
            }
          >
            {member.exempt ? "Ask them to pay a share" : "Let them off paying"}
          </DropdownMenuItem>
          {!fixed && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="bad"
                onSelect={() =>
                  navigate(tripPath(trip.id, `refund/${member.id}`))
                }
              >
                Refund or take off the trip
              </DropdownMenuItem>
              {/* With no money to work out, they can go straight away. */}
              {!hasPaid && (
                <DropdownMenuItem
                  className="bad"
                  onSelect={() => setConfirmRemove(true)}
                >
                  {member.rsvp === "pending"
                    ? "Take back the invite"
                    : "Remove, nothing to refund"}
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={`Remove ${member.name}?`}
        description={
          <>
            <p>
              They won’t be able to open {trip.name} any more. If a split is
              still owed between you, settle that first.
            </p>
            {documents.length > 0 && (
              <p className="mt-3 font-semibold text-(--warn)">
                {documents.length === 1
                  ? "Their document goes with them, file included."
                  : `Their ${documents.length} documents go with them, files included.`}
              </p>
            )}
          </>
        }
        confirmLabel="Remove them"
        cancelLabel="Keep them"
        onConfirm={async () => {
          await removeMember(trip.id, member.id);
          toast(`${shortName(member.name)} is off the trip`);
        }}
        errorMessage={`We couldn’t remove ${member.name}. Try again.`}
      />
    </>
  );
};
