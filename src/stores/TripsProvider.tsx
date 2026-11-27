import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  formatMoney,
  plural,
  sameAmount,
  shortName,
  startOfToday,
  toISODate,
} from "@/lib/format";
import { nudgeAmount } from "@/lib/ledger";
import { isActiveTrip, planTotal } from "@/lib/trip-stats";
import { ApiError, errorMessage } from "@/services/api/client";
import { moneyService } from "@/services/money";
import { tripsService, type TripInput } from "@/services/trips";
import type {
  LedgerSettings,
  Split,
  SplitShare,
  Trip,
  TripsStats,
  TripSummary,
} from "@/types/trip";
import { mergeTrip } from "./trip-defaults";
import { activity, newId, yourMessage } from "./trip-helpers";
import { TripsContext, type TripsContextValue } from "./trips-context";
import { useLogistics } from "./useLogistics";

const newBookingRef = () => `EX-${Math.floor(10_000 + Math.random() * 90_000)}`;

/** Trips that aren't over come first, soonest first; then the latest ended. */
function byRelevance(a: TripSummary, b: TripSummary) {
  const active = isActiveTrip(a);
  if (active !== isActiveTrip(b)) return active ? -1 : 1;
  const order = (a.startDate ?? "").localeCompare(b.startDate ?? "");
  return active ? order : -order;
}

interface TripsProviderProps {
  /** The signed-in organizer, to tell which member is you. */
  userId: string;
  children: ReactNode;
}

export function TripsProvider({ userId, children }: TripsProviderProps) {
  const [list, setList] = useState<{
    trips: TripSummary[];
    stats: TripsStats;
  } | null>(null);
  const [tripsError, setTripsError] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, Trip>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const listRequest = useRef<Promise<void> | null>(null);
  /** The latest load of each trip; answers to earlier ones are dropped. */
  const tripRequests = useRef(new Map<string, number>());

  const reloadTrips = useCallback(() => {
    listRequest.current ??= tripsService
      .list()
      .then(
        ({ trips, stats }) => {
          setList({ trips: trips.sort(byRelevance), stats });
          setTripsError(null);
        },
        (error) =>
          setTripsError(
            errorMessage(error, "We couldn't load your trips. Try again."),
          ),
      )
      .finally(() => {
        listRequest.current = null;
      });
    return listRequest.current;
  }, []);

  useEffect(() => {
    void reloadTrips();
  }, [reloadTrips]);

  /** Changes a loaded trip in memory. */
  const updateTrip = useCallback(
    (tripId: string, update: (trip: Trip) => Trip) =>
      setDetails((all) =>
        all[tripId] ? { ...all, [tripId]: update(all[tripId]) } : all,
      ),
    [],
  );

  /** Notes something you did in the activity feed. */
  const noteActivity = useCallback(
    (tripId: string, text: string) =>
      updateTrip(tripId, (trip) => ({
        ...trip,
        activity: [activity(text), ...trip.activity],
      })),
    [updateTrip],
  );

  const logistics = useLogistics({ updateTrip, noteActivity });

  const loadTrip = useCallback(
    async (tripId: string) => {
      const request = (tripRequests.current.get(tripId) ?? 0) + 1;
      tripRequests.current.set(tripId, request);
      const [trip, money, logisticsParts] = await Promise.all([
        tripsService.get(tripId, userId),
        moneyService.get(tripId),
        logistics.load(tripId),
      ]);
      if (tripRequests.current.get(tripId) !== request) return;
      const loaded = { ...trip, ...money, ...logisticsParts() };
      setDetails((all) => ({
        ...all,
        [tripId]: mergeTrip(loaded, all[tripId]),
      }));
    },
    [userId, logistics],
  );

  /** Drops loads already under way, which may have missed a change. */
  const dropLoads = useCallback((tripId: string) => {
    const request = tripRequests.current.get(tripId) ?? 0;
    tripRequests.current.set(tripId, request + 1);
  }, []);

  const loadSettlement = useCallback(
    async (tripId: string) => {
      const settlement = await moneyService.settlement(tripId);
      updateTrip(tripId, (trip) => ({ ...trip, settlement }));
    },
    [updateTrip],
  );

  /** Reloads a trip after a saved change and notes it in the activity feed. */
  const refresh = useCallback(
    async (tripId: string, note?: string) => {
      if (note) noteActivity(tripId, note);
      // The change itself is saved; if this fails, the next load shows it.
      await loadTrip(tripId).catch(() => {});
    },
    [loadTrip, noteActivity],
  );

  /** Gets the list again, after any load that may have missed a change. */
  const refreshList = useCallback(() => {
    void Promise.resolve(listRequest.current).then(reloadTrips);
  }, [reloadTrips]);

  const createTrip = useCallback(
    async (input: TripInput, draft: boolean) => {
      const id = await tripsService.create(input, draft);
      setSelectedId(id);
      refreshList();
      return id;
    },
    [refreshList],
  );

  const value = useMemo<TripsContextValue>(() => {
    const trips = list?.trips ?? null;
    const getTrip = (tripId: string | undefined) =>
      tripId ? details[tripId] : undefined;
    const getTripBasics = (tripId: string | undefined) =>
      getTrip(tripId) ?? trips?.find((t) => t.id === tripId);
    const nameOf = (tripId: string, memberId: string) =>
      shortName(
        getTrip(tripId)?.members.find((m) => m.id === memberId)?.name ??
          "someone",
      );

    /**
     * Settles a split share. Resolves to false when it already was: they've
     * just paid it, or someone else has marked it.
     */
    const settled = async (request: () => Promise<void>) => {
      try {
        await request();
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) return false;
        throw error;
      }
    };
    /** Shows a share as paid back before the reload confirms it. */
    const showSettled = (tripId: string, split: Split, share: SplitShare) => {
      dropLoads(tripId);
      updateTrip(tripId, (trip) => ({
        ...trip,
        splits: trip.splits.map((s) =>
          s.id === split.id
            ? {
                ...s,
                shares: s.shares.map((x) =>
                  x.id === share.id ? { ...x, settled: true } : x,
                ),
              }
            : s,
        ),
      }));
    };

    return {
      trips,
      stats: list?.stats ?? null,
      tripsError,
      reloadTrips,
      currentTrip:
        getTripBasics(selectedId ?? undefined) ??
        trips?.find(isActiveTrip) ??
        trips?.[0],
      selectTrip: setSelectedId,
      getTrip,
      getTripBasics,
      loadTrip,
      createTrip,

      saveTrip: async (trip, input, publish = false) => {
        await tripsService.update(trip.id, input, trip, publish);
        refreshList();
        await refresh(
          trip.id,
          publish
            ? "published the trip"
            : trip.status === "draft"
              ? undefined
              : "changed the trip settings",
        );
      },

      inviteMembers: async (tripId, invitees) => {
        // The backend takes one channel at a time: emails, then phones.
        const groups = [
          { by: "email" as const, list: invitees.filter((i) => "email" in i) },
          {
            by: "phone" as const,
            list: invitees.filter((i) => "phoneNumber" in i),
          },
        ].filter((g) => g.list.length);
        const result = { invited: 0, skippedDuplicates: 0 };
        try {
          for (const { by, list } of groups) {
            const sent = await tripsService.invite(tripId, list, by);
            result.invited += sent.invited;
            result.skippedDuplicates += sent.skippedDuplicates;
          }
        } finally {
          // After a failure too: the first group may have gone through.
          await refresh(
            tripId,
            result.invited
              ? `invited ${plural(result.invited, "person", "people")}`
              : undefined,
          );
        }
        return result;
      },

      approveJoinRequest: async (tripId, requestId) => {
        const request = getTrip(tripId)?.joinRequests.find(
          (r) => r.id === requestId,
        );
        await tripsService.decideJoinRequest(tripId, requestId, "APPROVE");
        await refresh(
          tripId,
          `approved ${shortName(request?.name ?? "someone")}`,
        );
      },

      denyJoinRequest: async (tripId, requestId) => {
        await tripsService.decideJoinRequest(tripId, requestId, "DENY");
        await refresh(tripId);
      },

      setMemberRole: async (tripId, memberIds, role) => {
        // One request each; a failed one doesn't stop the others.
        const results = await Promise.allSettled(
          memberIds.map((id) => tripsService.setMemberRole(tripId, id, role)),
        );
        await refresh(tripId);
        const failed = results.find((r) => r.status === "rejected");
        if (failed) throw failed.reason;
      },

      setMemberExempt: async (tripId, memberId, exempt) => {
        await tripsService.setMemberExempt(tripId, memberId, exempt);
        await refresh(tripId);
      },

      removeMember: async (tripId, memberId) => {
        const name = nameOf(tripId, memberId);
        await tripsService.removeMember(tripId, memberId);
        await refresh(tripId, `removed ${name}`);
      },

      sendPaymentReminder: async (tripId, reminder) => {
        const sentTo = await tripsService.sendReminder(tripId, reminder);
        const who =
          reminder.memberIds.length === 1
            ? nameOf(tripId, reminder.memberIds[0])
            : plural(sentTo, "member");
        noteActivity(tripId, `sent a payment reminder to ${who}`);
        return sentTo;
      },

      lockBookings: (tripId, planIds, mode) =>
        updateTrip(tripId, (trip) => {
          const plans = trip.plans.filter(
            (p) => planIds.includes(p.id) && p.status === "held",
          );
          if (!plans.length) return trip;
          const what = plural(plans.length, "booking");
          if (mode === "auto") {
            return {
              ...trip,
              plans: trip.plans.map((p) =>
                plans.includes(p) ? { ...p, autoLock: true } : p,
              ),
              activity: [
                activity(`scheduled ${what} to lock once payments clear`),
                ...trip.activity,
              ],
            };
          }
          const charged = plans.reduce((sum, p) => sum + planTotal(p), 0);
          return {
            ...trip,
            walletBalance: trip.walletBalance - charged,
            plans: trip.plans.map((p) =>
              plans.includes(p)
                ? {
                    ...p,
                    status: "locked",
                    autoLock: false,
                    bookingRef: p.bookingRef ?? newBookingRef(),
                  }
                : p,
            ),
            activity: [activity(`locked ${what}`), ...trip.activity],
          };
        }),

      closePoll: (tripId, pollId) =>
        updateTrip(tripId, (trip) => {
          const poll = trip.polls.find((p) => p.id === pollId);
          if (!poll || poll.status !== "open") return trip;
          // Ties go to the option listed first.
          const winner = poll.options.reduce((best, o) =>
            o.votes > best.votes ? o : best,
          );
          return {
            ...trip,
            polls: trip.polls.map((p) =>
              p.id === pollId
                ? {
                    ...p,
                    status: "closed",
                    closedOn: toISODate(startOfToday()),
                    winnerAdded: !!p.planId,
                  }
                : p,
            ),
            plans: trip.plans.map((p) =>
              p.id === poll.planId
                ? {
                    ...p,
                    title: `${p.title} — ${winner.label}`,
                    pricePerPerson: winner.pricePerPerson ?? 0,
                    status: "held",
                    pollId: undefined,
                  }
                : p,
            ),
            activity: [
              activity(`closed “${poll.question}”: ${winner.label} won`),
              ...trip.activity,
            ],
          };
        }),

      remindPollVoters: (tripId, pollId) =>
        updateTrip(tripId, (trip) => {
          const poll = trip.polls.find((p) => p.id === pollId);
          if (!poll) return trip;
          return {
            ...trip,
            activity: [
              activity(`reminded the group to vote on “${poll.question}”`),
              ...trip.activity,
            ],
          };
        }),

      sendMessage: (tripId, text) =>
        updateTrip(tripId, (trip) => ({
          ...trip,
          messages: [...trip.messages, yourMessage(trip, { text })],
        })),

      postAnnouncement: (tripId, { audience, text, pin }) =>
        updateTrip(tripId, (trip) => {
          const message = yourMessage(trip, { text, announcement: audience });
          return {
            ...trip,
            messages: [...trip.messages, message],
            pinnedMessageId: pin ? message.id : trip.pinnedMessageId,
            activity: [activity("posted an announcement"), ...trip.activity],
          };
        }),

      unpinMessage: (tripId) =>
        updateTrip(tripId, (trip) => ({ ...trip, pinnedMessageId: null })),

      setChatMuted: (tripId, muted) =>
        updateTrip(tripId, (trip) => ({ ...trip, chatMuted: muted })),

      saveWallet: async (trip, input) => {
        const wallet = await moneyService.saveWallet(trip.id, input);
        updateTrip(trip.id, (t) => ({ ...t, ...wallet }));
        refreshList();

        // The wallet is saved; what it doesn't cover takes its own requests.
        const changes = trip.members
          .filter((m) => m.rsvp === "going" && m.role !== "organizer")
          .map((m) => ({ ...m, pays: input.required.includes(m.id) }))
          .filter((m) => m.pays === !!m.exempt)
          .map((m) => tripsService.setMemberExempt(trip.id, m.id, !m.pays));
        if (
          input.mode === "custom" &&
          !sameAmount(input.perPerson, trip.budgetPerPerson)
        ) {
          changes.push(tripsService.setBudget(trip, input.perPerson));
        }
        const results = await Promise.allSettled(changes);
        await refresh(
          trip.id,
          trip.wallet ? "updated the group wallet" : "set up the group wallet",
        );
        const failed = results.find((r) => r.status === "rejected");
        if (failed) throw failed.reason;
      },

      updateLedger: async (trip, patch) => {
        const show = (settings: Partial<LedgerSettings>) =>
          updateTrip(trip.id, (t) => ({
            ...t,
            ledger: { ...t.ledger, ...settings },
          }));
        // Only what this changes, in case something else was changed since.
        const before = Object.fromEntries(
          Object.entries(trip.ledger).filter(([key]) => key in patch),
        );
        dropLoads(trip.id);
        show(patch);
        try {
          await moneyService.updateLedger(trip.id, patch);
        } catch (error) {
          show(before);
          throw error;
        }
      },

      createSplit: async (tripId, input) => {
        const splitId = await moneyService.createSplit(tripId, input);
        updateTrip(tripId, (trip) => ({
          ...trip,
          messages: [
            ...trip.messages,
            yourMessage(trip, { text: "", splitId }),
          ],
          activity: [
            activity(
              `split ${input.title} · ${formatMoney(input.amount, trip.currency)}`,
            ),
            ...trip.activity,
          ],
        }));
        await refresh(tripId);
      },

      markPaidBack: async (tripId, split, share) => {
        const name = nameOf(tripId, share.memberId);
        const paid = await settled(() =>
          moneyService.confirmShare(tripId, split.id, share.id),
        );
        showSettled(tripId, split, share);
        // The part already shows as paid; the balances follow.
        void refresh(
          tripId,
          paid ? `marked ${name}'s part of ${split.title} as paid back` : "",
        );
      },

      payBack: async (tripId, split, share, pin) => {
        const payer = split.paidBy ? nameOf(tripId, split.paidBy) : "someone";
        const paid = await settled(() =>
          moneyService.payShare(tripId, split.id, share.id, pin),
        );
        showSettled(tripId, split, share);
        void refresh(
          tripId,
          paid ? `paid ${payer} back for ${split.title}` : "",
        );
      },

      payIn: async (tripId, input) => {
        const { amount, debited } = await moneyService.contribute(
          tripId,
          input,
        );
        refreshList();
        const currency = getTrip(tripId)?.currency ?? input.currency;
        await refresh(tripId, `paid in ${formatMoney(amount, currency)}`);
        return debited;
      },

      recordSpend: async (tripId, input) => {
        await moneyService.spend(tripId, input);
        const currency = getTrip(tripId)?.currency;
        await refresh(
          tripId,
          `spent ${currency ? formatMoney(input.amount, currency) : input.amount} from the wallet on ${input.description}`,
        );
      },

      // Reminders rather than the backend's own nudge: its message leaves out
      // what people owe for splits.
      nudge: async (trip, members) => {
        const results = await Promise.allSettled(
          members.map((member) => {
            const amount = formatMoney(
              nudgeAmount(trip, member),
              trip.currency,
            );
            return tripsService.sendReminder(trip.id, {
              memberIds: [member.id],
              channels: ["push"],
              message: `Hi {first name}, you owe ${amount} for ${trip.name}. Tap Pay now to settle up.`,
            });
          }),
        );
        const sent = members.filter(
          (_, i) => results[i].status === "fulfilled",
        );
        if (sent.length) {
          const who =
            sent.length === 1
              ? shortName(sent[0].name)
              : plural(sent.length, "member");
          noteActivity(trip.id, `nudged ${who}`);
        }
        const failed = results.find((r) => r.status === "rejected");
        if (failed) throw failed.reason;
      },

      getWalletCsv: moneyService.walletCsv,

      ...logistics.actions,

      loadSettlement,

      closeTrip: async (tripId) => {
        const settlement = await moneyService.close(tripId);
        const closedAt = new Date().toISOString();
        dropLoads(tripId);
        updateTrip(tripId, (t) => ({
          ...t,
          settlement,
          status: "settled",
          settledAt: closedAt,
          messages: [
            ...t.messages,
            {
              id: newId("msg"),
              text: "You closed the trip. Everyone was told it's settled.",
              at: closedAt,
            },
          ],
        }));
        refreshList();
        await refresh(tripId, "closed the trip");
      },
    };
  }, [
    list,
    tripsError,
    details,
    selectedId,
    reloadTrips,
    loadTrip,
    createTrip,
    refresh,
    refreshList,
    updateTrip,
    noteActivity,
    dropLoads,
    loadSettlement,
    logistics,
  ]);

  return (
    <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
  );
}
