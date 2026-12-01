import { useMemo, useState } from "react";
import { docLabel } from "@/lib/documents";
import { plural, shortName } from "@/lib/format";
import { moveMember, roomOf } from "@/lib/rooms";
import {
  checklistService,
  documentsService,
  roomsService,
} from "@/services/logistics";
import type {
  ChecklistItem,
  Trip,
  TripLogisticsPart,
  TripLogisticsParts,
} from "@/types/trip";
import { createChangeQueue } from "./change-queue";
import type { TripsContextValue } from "./trips-context";

type Part = keyof TripLogisticsParts;
type Update = (trip: Trip) => Trip;

const LOADERS: {
  [P in Part]: (tripId: string) => Promise<TripLogisticsParts[P]>;
} = {
  rooms: roomsService.get,
  documents: documentsService.get,
  checklist: checklistService.get,
};
const PARTS = Object.keys(LOADERS) as Part[];

type LogisticsActions = Pick<
  TripsContextValue,
  | "saveRoom"
  | "roomOptions"
  | "deleteRoom"
  | "assignRoom"
  | "setRoomSplit"
  | "updateDocSettings"
  | "addDocument"
  | "documentLink"
  | "setDocVisibility"
  | "deleteDocument"
  | "dismissReport"
  | "requestDocuments"
  | "addChecklistItem"
  | "updateChecklistItem"
  | "removeChecklistItem"
  | "applyTemplate"
>;

interface Logistics {
  /**
   * Loads every part. Call what it resolves to just before using them: it
   * leaves out any that have been changed in the meantime.
   */
  load: (tripId: string) => Promise<() => Partial<TripLogisticsPart>>;
  actions: LogisticsActions;
}

interface LogisticsOptions {
  /** Changes a loaded trip in memory. */
  updateTrip: (tripId: string, update: Update) => void;
  /** Adds what you did to the activity feed. */
  noteActivity: (tripId: string, text: string) => void;
}

const changeItem = (
  trip: Trip,
  itemId: string,
  fields: Partial<ChecklistItem>,
): Trip => ({
  ...trip,
  checklist: trip.checklist.map((i) =>
    i.id === itemId ? { ...i, ...fields } : i,
  ),
});

/** Rooms, documents and the checklist: loading them, and changing them. */
export function useLogistics({
  updateTrip,
  noteActivity,
}: LogisticsOptions): Logistics {
  const [changes] = useState(createChangeQueue);

  return useMemo(() => {
    const keyOf = (tripId: string, part: Part) => `${tripId}/${part}`;

    const loadPart = async (tripId: string, part: Part) => {
      const holds = changes.watch(keyOf(tripId, part));
      const loaded: Partial<TripLogisticsPart> = await LOADERS[part](tripId);
      return () => (holds() ? loaded : {});
    };

    /** If this fails, the next load catches up. */
    const reload = async (tripId: string, part: Part) => {
      const current = await loadPart(tripId, part).catch(() => null);
      if (!current) return;
      const loaded = current();
      updateTrip(tripId, (trip) => ({ ...trip, ...loaded }));
    };

    /** Saves a change, then shows it. */
    const save = async <T>(
      tripId: string,
      part: Part,
      request: () => Promise<T>,
      note?: string,
    ) => {
      try {
        const result = await changes.run(keyOf(tripId, part), request);
        if (note) noteActivity(tripId, note);
        return result;
      } finally {
        // After a failure too: someone else may have changed it first.
        await reload(tripId, part);
      }
    };

    /** Shows a change right away, and takes it back if saving it fails. */
    const show = async (
      tripId: string,
      part: Part,
      apply: Update,
      undo: Update,
      request: () => Promise<unknown>,
    ) => {
      updateTrip(tripId, apply);
      try {
        await changes.run(keyOf(tripId, part), request);
      } catch (error) {
        updateTrip(tripId, undo);
        throw error;
      } finally {
        void reload(tripId, part);
      }
    };

    const actions: LogisticsActions = {
      saveRoom: async (tripId, input, roomId) => {
        if (roomId) {
          await save(tripId, "rooms", () =>
            roomsService.update(tripId, roomId, input),
          );
          return { roomId, unplaced: [] };
        }
        return save(
          tripId,
          "rooms",
          async () => {
            const id = await roomsService.create(tripId, input);
            // The room is saved by now, so a failure here doesn't undo it.
            const unplaced: string[] = [];
            for (const memberId of input.occupantIds ?? []) {
              try {
                await roomsService.assign(tripId, id, memberId);
              } catch {
                unplaced.push(memberId);
              }
            }
            return { roomId: id, unplaced };
          },
          `added ${input.name}`,
        );
      },

      deleteRoom: (tripId, room) =>
        save(
          tripId,
          "rooms",
          () => roomsService.delete(tripId, room.id),
          `removed ${room.name}`,
        ),

      assignRoom: (trip, memberId, roomId) => {
        const move =
          (to: string | null): Update =>
          (t) => ({ ...t, rooms: moveMember(t.rooms, memberId, to) });
        return show(
          trip.id,
          "rooms",
          move(roomId),
          move(roomOf(trip, memberId)?.id ?? null),
          () =>
            roomId
              ? roomsService.assign(trip.id, roomId, memberId)
              : roomsService.unassign(trip.id, memberId),
        );
      },

      setRoomSplit: (tripId, on) =>
        show(
          tripId,
          "rooms",
          (t) => ({ ...t, roomSplit: on }),
          (t) => ({ ...t, roomSplit: !on }),
          () => roomsService.setSplit(tripId, on),
        ),

      updateDocSettings: (trip, patch) => {
        // Only what this changes, in case something else was changed since.
        const before = Object.fromEntries(
          Object.entries(trip.docSettings).filter(([key]) => key in patch),
        );
        const set =
          (settings: Partial<Trip["docSettings"]>): Update =>
          (t) => ({ ...t, docSettings: { ...t.docSettings, ...settings } });
        return show(trip.id, "documents", set(patch), set(before), () =>
          documentsService.updateSettings(trip.id, patch),
        );
      },

      addDocument: (tripId, input) =>
        save(
          tripId,
          "documents",
          () => documentsService.create(tripId, input),
          `uploaded ${input.name}`,
        ),

      documentLink: documentsService.link,
      roomOptions: roomsService.options,

      setDocVisibility: (tripId, doc, visibleTo) => {
        const set =
          (value: typeof visibleTo): Update =>
          (t) => ({
            ...t,
            documents: t.documents.map((d) =>
              d.id === doc.id ? { ...d, visibleTo: value } : d,
            ),
          });
        return show(
          tripId,
          "documents",
          set(visibleTo),
          set(doc.visibleTo),
          () => documentsService.setVisibility(tripId, doc.id, visibleTo),
        );
      },

      deleteDocument: (tripId, doc) =>
        save(
          tripId,
          "documents",
          () => documentsService.delete(tripId, doc.id),
          `removed ${doc.name}`,
        ),

      dismissReport: (tripId, docId) =>
        save(tripId, "documents", () =>
          documentsService.dismissReport(tripId, docId),
        ),

      requestDocuments: async (trip, input) => {
        try {
          await documentsService.request(trip.id, input);
        } finally {
          // Someone may have uploaded one since the page loaded.
          void reload(trip.id, "documents");
        }
        // Who was asked for what: only what each person was missing.
        const at = new Date().toISOString();
        const asked = trip.requirements
          .filter((r) => input.docTypes.includes(r.docType))
          .flatMap((r) =>
            r.missing
              .filter((id) => input.memberIds.includes(id))
              .map((memberId) => ({ docType: r.docType, memberId, at })),
          );
        updateTrip(trip.id, (t) => ({
          ...t,
          docRequests: [...t.docRequests, ...asked],
        }));
        const people = [...new Set(asked.map((r) => r.memberId))];
        const only = trip.members.find((m) => m.id === people[0]);
        const who =
          people.length === 1 && only
            ? shortName(only.name)
            : plural(
                people.length || input.memberIds.length,
                "person",
                "people",
              );
        const what = input.docTypes
          .map((t) => docLabel(t).toLowerCase())
          .join(" and ");
        const repeat = input.repeatEveryDays
          ? `, asking again every ${plural(input.repeatEveryDays, "day")}`
          : "";
        noteActivity(trip.id, `asked ${who} for their ${what}${repeat}`);
      },

      addChecklistItem: (tripId, input) =>
        save(tripId, "checklist", () => checklistService.create(tripId, input)),

      updateChecklistItem: (tripId, item, patch) => {
        const before =
          "done" in patch
            ? { done: item.done }
            : { assigneeId: item.assigneeId };
        return show(
          tripId,
          "checklist",
          (t) => changeItem(t, item.id, patch),
          (t) => changeItem(t, item.id, before),
          () => checklistService.update(tripId, item.id, patch),
        );
      },

      removeChecklistItem: (tripId, itemId) =>
        save(tripId, "checklist", () =>
          checklistService.delete(tripId, itemId),
        ),

      applyTemplate: (tripId, templateId) =>
        save(tripId, "checklist", () =>
          checklistService.applyTemplate(tripId, templateId),
        ),
    };

    return {
      load: async (tripId) => {
        const parts = await Promise.all(
          PARTS.map((part) => loadPart(tripId, part)),
        );
        return () => Object.assign({}, ...parts.map((current) => current()));
      },
      actions,
    };
  }, [changes, updateTrip, noteActivity]);
}
