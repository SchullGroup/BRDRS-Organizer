import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { formatMoney, plural, sameAmount, shortName } from "@/lib/format";
import { nudgeAmount } from "@/lib/ledger";
import { goingMembers } from "@/lib/schemas/itinerary";
import { isActiveTrip } from "@/lib/trip-stats";
import { ApiError, errorMessage } from "@/services/api/client";
import { chatService } from "@/services/chat";
import { itineraryService } from "@/services/itinerary";
import { moneyService } from "@/services/money";
import { tripsService, type TripInput } from "@/services/trips";
import type {
  LedgerSettings,
  OutgoingMessage,
  Split,
  SplitShare,
  Trip,
  TripChat,
  TripsStats,
  TripSummary,
} from "@/types/trip";
import { mergeTrip } from "./trip-defaults";
import { activity } from "./trip-helpers";
import { TripsContext, type TripsContextValue } from "./trips-context";
import { useLogistics } from "./useLogistics";

/** The latest page of the chat, after any earlier pages already loaded. */
function withEarlier(latest: TripChat, current: TripChat | null): TripChat {
  const from = latest.messages[0]?.at;
  if (!current || !from) return latest;
  const earlier = current.messages.filter((m) => m.at < from);
  if (!earlier.length) return latest;
  return {
    ...latest,
    messages: [...earlier, ...latest.messages],
    earlierBefore: current.earlierBefore,
  };
}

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
      const [trip, money, itinerary, logisticsParts] = await Promise.all([
        tripsService.get(tripId, userId),
        moneyService.get(tripId),
        itineraryService.get(tripId),
        logistics.load(tripId),
      ]);
      if (tripRequests.current.get(tripId) !== request) return;
      const loaded = { ...trip, ...money, ...itinerary, ...logisticsParts() };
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

  /** The latest load of each trip's chat; answers to earlier ones are dropped. */
  const chatRequests = useRef(new Map<string, number>());

  const loadChat = useCallback(
    async (tripId: string) => {
      const request = (chatRequests.current.get(tripId) ?? 0) + 1;
      chatRequests.current.set(tripId, request);
      const latest = await chatService.get(tripId);
      if (chatRequests.current.get(tripId) !== request) return;
      updateTrip(tripId, (trip) => ({
        ...trip,
        chat: {
          ...withEarlier(latest, trip.chat),
          outgoing: trip.chat?.outgoing ?? [],
        },
      }));
    },
    [updateTrip],
  );

  /** Each trip's latest send, so messages go out in the order you sent them. */
  const sendQueues = useRef(new Map<string, Promise<unknown>>());
  const localIds = useRef(0);

  const updateOutgoing = useCallback(
    (tripId: string, update: (list: OutgoingMessage[]) => OutgoingMessage[]) =>
      updateTrip(tripId, (trip) =>
        trip.chat
          ? {
              ...trip,
              chat: { ...trip.chat, outgoing: update(trip.chat.outgoing) },
            }
          : trip,
      ),
    [updateTrip],
  );

  /** Sends a message waiting in the chat, after any sent before it. */
  const deliver = useCallback(
    (tripId: string, localId: string, text: string) => {
      const markFailed = (failed: boolean) =>
        updateOutgoing(tripId, (list) =>
          list.map((m) => (m.localId === localId ? { ...m, failed } : m)),
        );
      markFailed(false);
      const sending = (sendQueues.current.get(tripId) ?? Promise.resolve())
        .catch(() => {})
        .then(() => chatService.send(tripId, text));
      sendQueues.current.set(tripId, sending);
      sending.then(
        (message) => {
          // A load that started before it was saved would take it away again.
          const request = chatRequests.current.get(tripId) ?? 0;
          chatRequests.current.set(tripId, request + 1);
          updateTrip(tripId, (trip) => {
            const chat = trip.chat;
            if (!chat) return trip;
            const known = chat.messages.some((m) => m.id === message.id);
            return {
              ...trip,
              chat: {
                ...chat,
                messages: known ? chat.messages : [...chat.messages, message],
                outgoing: chat.outgoing.filter((m) => m.localId !== localId),
              },
            };
          });
        },
        () => markFailed(true),
      );
    },
    [updateTrip, updateOutgoing],
  );

  const markChatRead = useCallback((tripId: string) => {
    void chatService.markRead(tripId).catch(() => {});
  }, []);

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

      inviteMembers: async (tripId, { invitees, ...options }) => {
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
            const sent = await tripsService.invite(
              tripId,
              { ...options, invitees: list },
              by,
            );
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

      setInviteExpiry: async (tripId, expiry) => {
        const link = await tripsService.setInviteExpiry(tripId, expiry);
        updateTrip(tripId, (trip) => ({ ...trip, ...link }));
      },

      resetInviteLink: async (tripId) => {
        const link = await tripsService.resetInviteLink(tripId);
        updateTrip(tripId, (trip) => ({ ...trip, ...link }));
        noteActivity(tripId, "reset the invite link");
      },

      sendReminder: async (tripId, reminder) => {
        const sentTo = await tripsService.sendReminder(tripId, reminder);
        const who =
          reminder.memberIds.length === 1
            ? nameOf(tripId, reminder.memberIds[0])
            : plural(sentTo, "member");
        const what =
          reminder.kind === "rsvp" ? "an RSVP reminder" : "a payment reminder";
        const repeat = reminder.repeatEveryDays
          ? `, repeating every ${plural(reminder.repeatEveryDays, "day")}`
          : "";
        noteActivity(tripId, `sent ${what} to ${who}${repeat}`);
        return sentTo;
      },

      previewReminder: tripsService.previewReminder,

      addPlan: async (tripId, input) => {
        await itineraryService.addPlan(tripId, input);
        await refresh(tripId, `added ${input.title} to Day ${input.day}`);
      },

      updatePlan: async (tripId, plan, input) => {
        await itineraryService.updatePlan(tripId, plan, input);
        const trip = getTrip(tripId);
        const going = trip ? goingMembers(trip).map((m) => m.id) : [];
        const wanted = input.memberIds ?? going;
        // Everyone going already is, when the count says so.
        const unchanged =
          input.memberIds === undefined ||
          (input.memberIds === null && plan.going === going.length);
        // There's no list of who's going, so each person is set.
        const results = unchanged
          ? []
          : await Promise.allSettled(
              going.map((memberId) =>
                itineraryService.setAttendance(
                  tripId,
                  plan.id,
                  memberId,
                  wanted.includes(memberId),
                ),
              ),
            );
        await refresh(tripId, `changed ${input.title}`);
        const failed = results.find((r) => r.status === "rejected");
        if (failed) throw failed.reason;
      },

      addPollOption: async (tripId, poll, option) => {
        // It's the kind of plan the poll fills.
        const category = getTrip(tripId)?.plans.find(
          (p) => p.pollId === poll.id,
        )?.category;
        await itineraryService.addPollOption(tripId, poll.id, {
          ...option,
          category,
        });
        await refresh(
          tripId,
          `added “${option.label}” to the poll “${poll.question}”`,
        );
      },

      removePlan: async (tripId, planId) => {
        const plan = getTrip(tripId)?.plans.find((p) => p.id === planId);
        await itineraryService.removePlan(tripId, planId);
        await refresh(
          tripId,
          plan ? `removed ${plan.title} from the itinerary` : undefined,
        );
      },

      startPoll: async (tripId, input) => {
        await itineraryService.startPoll(tripId, input);
        await refresh(tripId, `started a poll: “${input.question}”`);
      },

      deletePoll: async (tripId, pollId) => {
        const poll = getTrip(tripId)?.polls.find((p) => p.id === pollId);
        await itineraryService.deletePoll(tripId, pollId);
        await refresh(
          tripId,
          poll ? `deleted the poll “${poll.question}”` : undefined,
        );
      },

      previewLock: itineraryService.lockPreview,

      lockBookings: async (tripId, planIds, mode) => {
        try {
          const result = await itineraryService.lock(tripId, planIds, mode);
          const note = result.scheduled
            ? `scheduled ${plural(result.scheduled, "booking")} to lock once everyone has paid`
            : result.locked
              ? `locked ${plural(result.locked, "booking")}`
              : undefined;
          if (note) noteActivity(tripId, note);
          return result;
        } finally {
          // After a failure too: some may have locked before it.
          await refresh(tripId);
        }
      },

      closePoll: async (tripId, pollId, optionId) => {
        const poll = getTrip(tripId)?.polls.find((p) => p.id === pollId);
        try {
          await itineraryService.closePoll(tripId, pollId, optionId);
        } catch (error) {
          // Already closed: by someone else, or when its voting time ran out.
          if (!(error instanceof ApiError && error.status === 409)) throw error;
        }
        await refresh(
          tripId,
          poll ? `closed the poll “${poll.question}”` : undefined,
        );
      },

      remindPollVoters: async (tripId, pollId) => {
        const poll = getTrip(tripId)?.polls.find((p) => p.id === pollId);
        const reminded = await itineraryService.remindVoters(tripId, pollId);
        if (poll && reminded) {
          noteActivity(
            tripId,
            `reminded ${plural(reminded, "person", "people")} to vote on “${poll.question}”`,
          );
        }
        return reminded;
      },

      approvePlan: async (tripId, planId) => {
        const plan = getTrip(tripId)?.plans.find((p) => p.id === planId);
        await itineraryService.approvePlan(tripId, planId);
        await refresh(tripId, plan ? `approved ${plan.title}` : undefined);
      },

      importSources: itineraryService.importSources,
      importPreview: itineraryService.importPreview,

      importItinerary: async (input) => {
        const result = await itineraryService.importItinerary(input);
        setSelectedId(result.tripId);
        refreshList();
        return result;
      },

      undoImport: async (tripId) => {
        await itineraryService.undoImport(tripId);
        await refresh(tripId, "undid the itinerary import");
      },

      loadChat,
      markChatRead,

      loadEarlierMessages: async (tripId) => {
        const before = getTrip(tripId)?.chat?.earlierBefore;
        if (!before) return;
        const earlier = await chatService.earlier(tripId, before);
        updateTrip(tripId, (trip) => {
          const chat = trip.chat;
          if (!chat || chat.earlierBefore !== before) return trip;
          const known = new Set(chat.messages.map((m) => m.id));
          return {
            ...trip,
            chat: {
              ...chat,
              messages: [
                ...earlier.messages.filter((m) => !known.has(m.id)),
                ...chat.messages,
              ],
              earlierBefore: earlier.earlierBefore,
            },
          };
        });
      },

      searchMessages: chatService.search,

      sendMessage: (tripId, text) => {
        localIds.current += 1;
        const localId = `local-${localIds.current}`;
        const at = new Date().toISOString();
        updateOutgoing(tripId, (list) => [
          ...list,
          { localId, text, at, failed: false },
        ]);
        deliver(tripId, localId, text);
      },

      resendMessage: (tripId, localId) => {
        const message = getTrip(tripId)?.chat?.outgoing.find(
          (m) => m.localId === localId,
        );
        if (message?.failed) deliver(tripId, localId, message.text);
      },

      discardMessage: (tripId, localId) =>
        updateOutgoing(tripId, (list) =>
          list.filter((m) => m.localId !== localId),
        ),

      postAnnouncement: async (tripId, announcement) => {
        const notified = await chatService.announce(tripId, announcement);
        noteActivity(tripId, "posted an announcement");
        await loadChat(tripId).catch(() => {});
        return notified;
      },

      pinMessage: async (tripId, messageId) => {
        await chatService.pin(tripId, messageId);
        await loadChat(tripId).catch(() => {});
      },

      unpinMessage: async (tripId, messageId) => {
        await chatService.unpin(tripId, messageId);
        await loadChat(tripId).catch(() => {});
      },

      deleteMessage: async (tripId, messageId) => {
        await chatService.remove(tripId, messageId);
        await loadChat(tripId).catch(() => {});
      },

      setChatMuted: async (tripId, muted) => {
        const show = (on: boolean) =>
          updateTrip(tripId, (trip) =>
            trip.chat ? { ...trip, chat: { ...trip.chat, muted: on } } : trip,
          );
        show(muted);
        try {
          await chatService.setMuted(tripId, muted);
        } catch (error) {
          show(!muted);
          throw error;
        }
      },

      saveWallet: async (trip, input) => {
        const wallet = await moneyService.saveWallet(trip.id, input);
        updateTrip(trip.id, (t) => ({ ...t, ...wallet }));
        refreshList();

        // Who must pay in is saved with the wallet; the standard share isn't.
        const changes: Promise<unknown>[] = [];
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

      pauseAutoCharge: async (trip, saved, paused) => {
        const wallet = await moneyService.saveWallet(trip.id, {
          ...saved,
          // Limits stay as they are.
          coOrganizerSpendLimit: undefined,
          autoChargePaused: paused,
        });
        updateTrip(trip.id, (t) => ({ ...t, ...wallet }));
        noteActivity(
          trip.id,
          paused ? "paused auto-charge" : "resumed auto-charge",
        );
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
        await moneyService.createSplit(tripId, input);
        const currency = getTrip(tripId)?.currency;
        await refresh(
          tripId,
          `split ${input.title}${currency ? ` · ${formatMoney(input.amount, currency)}` : ""}`,
        );
        // The split is shared in the chat too.
        if (getTrip(tripId)?.chat) void loadChat(tripId).catch(() => {});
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
              kind: "payment",
              memberIds: [member.id],
              repeatEveryDays: null,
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
    loadChat,
    markChatRead,
    updateOutgoing,
    deliver,
    logistics,
  ]);

  return (
    <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
  );
}
