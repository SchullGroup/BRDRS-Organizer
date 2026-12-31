import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "@/kit/toast";
import { goingMembers } from "@/lib/schemas/itinerary";
import { plural } from "@/components/format";
import { LIVE } from "@/config/env";
import { depositOf, depositSchedule, paymentsAfter } from "@/lib/schemas/trip";
import { isActiveTrip } from "@/lib/trip-stats";
import { ApiError, errorMessage } from "@/services/api/client";
import { chatService } from "@/services/chat";
import { itineraryService } from "@/services/itinerary";
import { moneyService } from "@/services/money";
import { tripsService, type TripInput } from "@/services/trips";
import { uploadFile } from "@/services/upload";
import type {
  ChatMessage,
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
import { TripsContext, type TripsContextValue } from "./trips-context";
import { useLogistics } from "./useLogistics";

/** Private files go in their own folders on the bucket. */
const CHAT_FOLDER = "groupTripChat";
const RECEIPT_FOLDER = "groupTripReceipts";

const DRAFT_DEPOSIT =
  "The draft is saved, but not the day the deposit is due. Choose it again before you publish.";

/** How long a live chat request waits for something new, in seconds. */
const CHAT_WAIT = 20;

/** Adds messages that aren't on the list yet, keeping it oldest first. */
function addMessages(list: ChatMessage[], added: ChatMessage[]) {
  const known = new Set(list.map((m) => m.id));
  const fresh = added.filter((m) => !known.has(m.id));
  if (!fresh.length) return list;
  return [...list, ...fresh].sort((a, b) => a.at.localeCompare(b.at));
}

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
            errorMessage(error, "We couldn’t load your trips. Try again."),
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

  /**
   * Gets the activity feed, readiness, disputes and reminders again, after a
   * change. If it fails, the next load catches up.
   */
  const reloadOverview = useCallback(
    async (tripId: string) => {
      const overview = await tripsService.overview(tripId).catch(() => null);
      if (overview) updateTrip(tripId, (trip) => ({ ...trip, ...overview }));
    },
    [updateTrip],
  );

  const logistics = useLogistics({ updateTrip, reloadOverview });

  const loadTrip = useCallback(
    async (tripId: string) => {
      const request = (tripRequests.current.get(tripId) ?? 0) + 1;
      tripRequests.current.set(tripId, request);
      const [trip, money, itinerary, logisticsParts, overview] =
        await Promise.all([
          tripsService.get(tripId, userId),
          moneyService.get(tripId),
          itineraryService.get(tripId),
          logistics.load(tripId),
          // The trip can be shown without these.
          tripsService.overview(tripId).catch(() => ({})),
        ]);
      if (tripRequests.current.get(tripId) !== request) return;
      const loaded = {
        ...trip,
        ...money,
        ...itinerary,
        ...logisticsParts(),
        ...overview,
      };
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
      const newest = latest.messages.at(-1)?.at ?? null;
      if (chatRequests.current.get(tripId) !== request) return newest;
      updateTrip(tripId, (trip) => ({
        ...trip,
        chat: {
          ...withEarlier(latest, trip.chat),
          outgoing: trip.chat?.outgoing ?? [],
        },
      }));
      return newest;
    },
    [updateTrip],
  );

  /**
   * Long-polls for what changed in the chat since `from` until the signal
   * aborts. Each answer says where to ask from next.
   */
  const followChat = useCallback(
    (tripId: string, from: string | null, signal: AbortSignal) => {
      const loop = async () => {
        // Messages already loaded may come again; they're skipped by id.
        let after = from ?? new Date(Date.now() - 60_000).toISOString();
        let failures = 0;
        while (!signal.aborted) {
          try {
            const update = await chatService.updates(
              tripId,
              after,
              CHAT_WAIT,
              signal,
            );
            failures = 0;
            after = update.serverTime;
            const deleted = new Set(update.deletedIds);
            updateTrip(tripId, (trip) => {
              const chat = trip.chat;
              if (!chat) return trip;
              return {
                ...trip,
                chat: {
                  ...chat,
                  messages: addMessages(chat.messages, update.messages).map(
                    (m) =>
                      deleted.has(m.id)
                        ? {
                            ...m,
                            deleted: true,
                            text: "",
                            attachment: undefined,
                          }
                        : m,
                  ),
                  pinned: update.pinned,
                  unread: update.unread,
                },
              };
            });
          } catch {
            if (signal.aborted) return;
            // Offline or a server error: try again, more slowly each time.
            failures += 1;
            await new Promise((resolve) =>
              setTimeout(resolve, Math.min(30, 3 * failures) * 1000),
            );
          }
        }
      };
      void loop();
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

  /** Files waiting to be sent, by their local id, to send them again. */
  const outgoingFiles = useRef(new Map<string, File>());

  /**
   * Sends a message waiting in the chat, after any sent before it. A file is
   * uploaded privately first, every time: a key can only be used once.
   */
  const deliver = useCallback(
    (tripId: string, localId: string, text: string) => {
      const markFailed = (failed: boolean) =>
        updateOutgoing(tripId, (list) =>
          list.map((m) => (m.localId === localId ? { ...m, failed } : m)),
        );
      markFailed(false);
      const file = outgoingFiles.current.get(localId);
      const send = async () => {
        if (!file) return chatService.send(tripId, text);
        const uploaded = await uploadFile(file, {
          folder: CHAT_FOLDER,
          visibility: "private",
        });
        return chatService.sendFile(tripId, {
          objectKey: uploaded.key,
          name: file.name.slice(0, 160),
          mimeType: file.type || undefined,
          size: file.size,
        });
      };
      const sending = (sendQueues.current.get(tripId) ?? Promise.resolve())
        .catch(() => {})
        .then(send);
      sendQueues.current.set(tripId, sending);
      sending.then(
        (message) => {
          // A load that started before it was saved would take it away again.
          const request = chatRequests.current.get(tripId) ?? 0;
          chatRequests.current.set(tripId, request + 1);
          outgoingFiles.current.delete(localId);
          // Live updates bring it too: it's matched by id.
          updateTrip(tripId, (trip) => {
            const chat = trip.chat;
            if (!chat) return trip;
            return {
              ...trip,
              chat: {
                ...chat,
                messages: addMessages(chat.messages, [message]),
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

  const markChatRead = useCallback(
    (tripId: string) => {
      updateTrip(tripId, (trip) =>
        trip.chat?.unread
          ? { ...trip, chat: { ...trip.chat, unread: 0 } }
          : trip,
      );
      void chatService.markRead(tripId).catch(() => {});
    },
    [updateTrip],
  );

  /** Reloads a trip, its activity feed included, after a saved change. */
  const refresh = useCallback(
    async (tripId: string) => {
      // The change itself is saved; if this fails, the next load shows it.
      await loadTrip(tripId).catch(() => {});
    },
    [loadTrip],
  );

  /** Gets the list again, after any load that may have missed a change. */
  const refreshList = useCallback(() => {
    void Promise.resolve(listRequest.current).then(reloadTrips);
  }, [reloadTrips]);

  /**
   * Turns on the group wallet for a trip with a deposit, so the payment dates
   * people were promised are already there. A draft keeps its deposit's date
   * this way: nobody can pay until it's published.
   */
  const startWallet = useCallback(
    async (
      tripId: string,
      input: TripInput,
      failed = "The trip is live, but the deposit wasn’t saved. Set it in the group wallet.",
    ) => {
      const schedule = depositSchedule(input);
      if (!schedule || !input.budgetPerPerson) return;
      try {
        const { members } = await tripsService.get(tripId, userId);
        await moneyService.saveWallet(tripId, {
          mode: "same",
          perPerson: input.budgetPerPerson,
          required: members.map((m) => m.id),
          schedule,
          // Nobody has agreed to be charged without asking.
          autoCharge: false,
          autoReminders: true,
        });
      } catch {
        // The trip itself is saved, and the wallet page asks for this again.
        toast(failed);
      }
    },
    [userId],
  );

  const createTrip = useCallback(
    async (input: TripInput, draft: boolean) => {
      const id = await tripsService.create(input, draft);
      if (!draft || LIVE)
        await startWallet(id, input, draft ? DRAFT_DEPOSIT : undefined);
      setSelectedId(id);
      refreshList();
      return id;
    },
    [refreshList, startWallet],
  );

  const value = useMemo<TripsContextValue>(() => {
    const trips = list?.trips ?? null;
    const getTrip = (tripId: string | undefined) =>
      tripId ? details[tripId] : undefined;
    const getTripBasics = (tripId: string | undefined) =>
      getTrip(tripId) ?? trips?.find((t) => t.id === tripId);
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
    /** Shows a share as paid back, or not, before the reload confirms it. */
    const showSettled = (
      tripId: string,
      split: Split,
      share: SplitShare,
      settled: boolean,
    ) => {
      dropLoads(tripId);
      updateTrip(tripId, (trip) => ({
        ...trip,
        splits: trip.splits.map((s) =>
          s.id === split.id
            ? {
                ...s,
                shares: s.shares.map((x) =>
                  x.id === share.id ? { ...x, settled } : x,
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
        const now = depositOf(trip),
          draft = trip.status === "draft";
        const moved =
          (now?.amount ?? null) !== input.deposit ||
          (!!now && now.due !== (input.depositDue ?? null));
        const payments = trip.wallet && paymentsAfter(trip, input),
          same = trip.paymentSchedule.every(
            (p, i) =>
              p.amount === payments?.[i]?.amount &&
              p.dueDate === payments[i].dueDate,
          );
        const save =
          payments &&
          !(same && payments.length === trip.paymentSchedule.length) &&
          (() => moneyService.saveSchedule(trip.id, payments));
        // They have to add up to what each person pays, so a new amount goes
        // first. Otherwise the wallet does: if it says no, the trip still agrees.
        const newAmount = input.budgetPerPerson !== trip.budgetPerPerson;
        if (save && !newAmount) await save();
        const invited = await tripsService.update(trip, input, publish);
        if (save && newAmount) {
          await save().catch(() =>
            toast(
              "Your changes are saved, but not the payment dates. Check them in the group wallet.",
            ),
          );
        }
        if (!trip.wallet && (publish || (draft ? LIVE : moved))) {
          await startWallet(
            trip.id,
            input,
            publish
              ? undefined
              : draft
                ? DRAFT_DEPOSIT
                : "Your changes are saved, but people can’t pay the deposit yet. Set up the group wallet to finish.",
          );
        }
        if (invited) toast(`${plural(invited, "invitation")} sent`);
        refreshList();
        await refresh(trip.id);
      },

      cancelTrip: async (tripId, reason, shareLoss) => {
        await tripsService.cancel(tripId, reason, shareLoss);
        refreshList();
        await refresh(tripId);
      },

      deleteTrip: async (tripId) => {
        await tripsService.delete(tripId);
        dropLoads(tripId);
        setDetails((current) => {
          const rest = { ...current };
          delete rest[tripId];
          return rest;
        });
        setList(
          (current) =>
            current && {
              ...current,
              trips: current.trips.filter((t) => t.id !== tripId),
            },
        );
        setSelectedId((id) => (id === tripId ? null : id));
        refreshList();
      },

      resolveDispute: async (tripId, disputeId, status, resolution) => {
        try {
          await tripsService.resolveDispute(
            tripId,
            disputeId,
            status,
            resolution,
          );
        } finally {
          // After a 409 too: someone else closed it.
          await reloadOverview(tripId);
        }
      },

      inviteMembers: async (tripId, input) => {
        try {
          return await tripsService.invite(tripId, input);
        } finally {
          await refresh(tripId);
        }
      },

      approveJoinRequest: async (tripId, requestId) => {
        await tripsService.decideJoinRequest(tripId, requestId, "APPROVE");
        await refresh(tripId);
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
        await tripsService.removeMember(tripId, memberId);
        await refresh(tripId);
      },

      setInviteExpiry: async (tripId, expiry) => {
        const link = await tripsService.setInviteExpiry(tripId, expiry);
        updateTrip(tripId, (trip) => ({ ...trip, ...link }));
      },

      setInviteCode: async (tripId, code) => {
        const link = await tripsService.setInviteCode(tripId, code);
        updateTrip(tripId, (trip) => ({ ...trip, ...link }));
      },

      resetInviteLink: async (tripId) => {
        const link = await tripsService.resetInviteLink(tripId);
        updateTrip(tripId, (trip) => ({ ...trip, ...link }));
      },

      sendReminder: async (tripId, reminder) => {
        const sentTo = await tripsService.sendReminder(tripId, reminder);
        void reloadOverview(tripId);
        return sentTo;
      },

      previewReminder: tripsService.previewReminder,

      addPlan: async (tripId, input) => {
        await itineraryService.addPlan(tripId, input);
        await refresh(tripId);
      },

      updatePlan: async (tripId, plan, input) => {
        await itineraryService.updatePlan(tripId, plan, input);
        const trip = getTrip(tripId);
        const going = trip ? goingMembers(trip).map((m) => m.id) : [];
        const wanted = new Set(input.memberIds ?? going);
        const now = new Set(plan.attendees.map((a) => a.id));
        // Only people going on the trip can be set.
        const add = going.filter((id) => wanted.has(id) && !now.has(id));
        const drop = going.filter((id) => !wanted.has(id) && now.has(id));
        const results = await Promise.allSettled([
          add.length &&
            itineraryService.setAttendance(tripId, plan.id, add, true),
          drop.length &&
            itineraryService.setAttendance(tripId, plan.id, drop, false),
        ]);
        await refresh(tripId);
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
        await refresh(tripId);
      },

      removePlan: async (tripId, planId) => {
        await itineraryService.removePlan(tripId, planId);
        await refresh(tripId);
      },

      startPoll: async (tripId, input) => {
        await itineraryService.startPoll(tripId, input);
        await refresh(tripId);
      },

      deletePoll: async (tripId, pollId) => {
        await itineraryService.deletePoll(tripId, pollId);
        await refresh(tripId);
      },

      previewLock: itineraryService.lockPreview,

      lockBookings: async (tripId, planIds, mode) => {
        try {
          return await itineraryService.lock(tripId, planIds, mode);
        } finally {
          // After a failure too: some may have locked before it.
          await refresh(tripId);
        }
      },

      closePoll: async (tripId, pollId, optionId) => {
        try {
          await itineraryService.closePoll(tripId, pollId, optionId);
        } catch (error) {
          // Already closed: by someone else, or when its voting time ran out.
          if (!(error instanceof ApiError && error.status === 409)) throw error;
        }
        await refresh(tripId);
      },

      remindPollVoters: async (tripId, pollId) => {
        const reminded = await itineraryService.remindVoters(tripId, pollId);
        void reloadOverview(tripId);
        return reminded;
      },

      approvePlan: async (tripId, planId) => {
        await itineraryService.approvePlan(tripId, planId);
        await refresh(tripId);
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
        await refresh(tripId);
      },

      loadChat,
      followChat,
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

      sendFile: (tripId, file) => {
        localIds.current += 1;
        const localId = `local-${localIds.current}`;
        const at = new Date().toISOString();
        outgoingFiles.current.set(localId, file);
        updateOutgoing(tripId, (list) => [
          ...list,
          {
            localId,
            text: "",
            file: {
              name: file.name,
              sizeKb: Math.max(1, Math.round(file.size / 1024)),
            },
            at,
            failed: false,
          },
        ]);
        deliver(tripId, localId, "");
      },

      chatFileLink: chatService.fileLink,

      resendMessage: (tripId, localId) => {
        const message = getTrip(tripId)?.chat?.outgoing.find(
          (m) => m.localId === localId,
        );
        if (message?.failed) deliver(tripId, localId, message.text);
      },

      discardMessage: (tripId, localId) => {
        outgoingFiles.current.delete(localId);
        updateOutgoing(tripId, (list) =>
          list.filter((m) => m.localId !== localId),
        );
      },

      postAnnouncement: async (tripId, announcement) => {
        const notified = await chatService.announce(tripId, announcement);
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
        // The invitation quotes the deposit, so it follows the first payment.
        await tripsService
          .setDeposit(trip.id, depositOf({ ...trip, ...wallet }))
          .catch(() =>
            toast(
              "The wallet is saved, but the invitation still shows the old deposit. Save it once more.",
            ),
          );
        refreshList();
        // Shares and the standard share changed with it.
        await refresh(trip.id);
      },

      updateWallet: async (trip, patch) => {
        const wallet = await moneyService.updateWallet(trip.id, patch);
        dropLoads(trip.id);
        updateTrip(trip.id, (t) => ({ ...t, ...wallet }));
        void reloadOverview(trip.id);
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
        await refresh(tripId);
        // The split is shared in the chat too.
        if (getTrip(tripId)?.chat) void loadChat(tripId).catch(() => {});
      },

      updateSplit: async (tripId, split, { receipt, ...patch }) => {
        // Each private file can be attached once, so it's always a new upload.
        const receiptKey =
          receipt === undefined
            ? undefined
            : receipt === null
              ? null
              : (
                  await uploadFile(receipt, {
                    folder: RECEIPT_FOLDER,
                    visibility: "private",
                  })
                ).key;
        await moneyService.updateSplit(tripId, split.id, {
          ...patch,
          receiptKey,
        });
        await refresh(tripId);
      },

      deleteSplit: async (tripId, split) => {
        try {
          await moneyService.deleteSplit(tripId, split.id);
        } catch (error) {
          // Someone else deleted it first.
          if (!(error instanceof ApiError && error.status === 404)) throw error;
        }
        await refresh(tripId);
      },

      markPaidBack: async (tripId, split, share) => {
        await settled(() =>
          moneyService.confirmShare(tripId, split.id, share.id),
        );
        showSettled(tripId, split, share, true);
        // The part already shows as paid; the balances follow.
        void refresh(tripId);
      },

      unmarkPaidBack: async (tripId, split, share) => {
        await moneyService.unconfirmShare(tripId, split.id, share.id);
        showSettled(tripId, split, share, false);
        void refresh(tripId);
      },

      payBack: async (tripId, split, share, pin) => {
        await settled(() =>
          moneyService.payShare(tripId, split.id, share.id, pin),
        );
        showSettled(tripId, split, share, true);
        void refresh(tripId);
      },

      payIn: async (tripId, input) => {
        const { debited } = await moneyService.contribute(tripId, input);
        refreshList();
        await refresh(tripId);
        return debited;
      },

      addCash: async (tripId, pin) => {
        await moneyService.addCash(tripId, pin);
        await refresh(tripId);
      },

      recordSpend: async (tripId, input) => {
        await moneyService.spend(tripId, input);
        await refresh(tripId);
      },

      nudge: async (trip, members) => {
        const results = await Promise.allSettled(
          members.map((member) => moneyService.nudge(trip.id, member.id)),
        );
        // "Nudged" shows from when each was sent.
        const sentAt = new Map(
          members.flatMap((member, i) => {
            const result = results[i];
            return result.status === "fulfilled"
              ? [[member.id, result.value] as const]
              : [];
          }),
        );
        dropLoads(trip.id);
        updateTrip(trip.id, (t) => ({
          ...t,
          balances: t.balances.map((b) =>
            sentAt.has(b.memberId)
              ? { ...b, lastNudgedAt: sentAt.get(b.memberId) ?? null }
              : b,
          ),
        }));
        void reloadOverview(trip.id);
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
        await refresh(tripId);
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
    startWallet,
    refresh,
    refreshList,
    updateTrip,
    reloadOverview,
    dropLoads,
    loadSettlement,
    loadChat,
    followChat,
    markChatRead,
    updateOutgoing,
    deliver,
    logistics,
  ]);

  return (
    <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
  );
}
