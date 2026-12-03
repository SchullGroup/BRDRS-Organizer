/**
 * A trip's rooms, documents and checklist, from BRDRS-BACKEND's
 * /group-trips/:id routes.
 */
import { localDay } from "@/lib/format";
import { api, ApiError } from "@/services/api/client";
import { endOfDay, toDay, tripUrl } from "@/services/trips";
import type {
  ChecklistItem,
  ChecklistTemplate,
  DocSettings,
  DocVisibility,
  FileType,
  ReminderChannel,
  Room,
  TripDocument,
  TripLogisticsParts,
} from "@/types/trip";

/** "Request documents": what to ask for, from whom, and how. */
export interface DocRequestInput {
  docTypes: string[];
  memberIds: string[];
  /** YYYY-MM-DD. Repeats stop after it. */
  uploadBy?: string;
  channels: ReminderChannel[];
  /** {first name}, {documents} and {date} are filled in for each person. */
  message: string;
  /** Asks again this often until they've uploaded it all; null for once. */
  repeatEveryDays: number | null;
}

/* ---------- Backend shapes ---------- */

type BackendVisibility = "ALL_MEMBERS" | "ORGANIZERS";
type BackendFileKind = "PDF" | "IMG" | "DOC";

interface BackendRooms {
  splitRoomCostByOccupants: boolean;
  rooms: {
    id: string;
    name: string;
    roomType: string | null;
    pricePerNight: number;
    capacity: number;
    bookingRef: string | null;
    offeringId: string | null;
    checkIn: string | null;
    checkOut: string | null;
    occupants: { id: string }[];
  }[];
}

interface BackendRoomOptions {
  hotels: {
    planId: string;
    name: string;
    roomTypes: {
      offeringId: string;
      name: string;
      bedType: string | null;
      sleeps: number | null;
      pricePerNight: number;
      roomsLeft: number | null;
    }[];
  }[];
}

interface BackendDocuments {
  settings: {
    membersCanUpload: boolean;
    defaultDocVisibility: BackendVisibility;
    requiredDocTypes: string[];
    /** Organizer-only types besides passports and visas. */
    sensitiveDocTypes: string[];
  };
  documents: {
    id: string;
    title: string;
    fileKind: BackendFileKind;
    docType: string;
    uploadedBy: string | null;
    visibility: BackendVisibility;
    status: "OK" | "PROTECTED" | "REPORTED";
    /** Organizers only, for a reported document. */
    report?: { reason: string | null; reportedBy: string | null };
    ownerMemberId: string | null;
    ownerName: string | null;
    fileSize: number | null;
    createdAt: string;
    /** Signed for a few minutes when private; null if it couldn't be. */
    fileUrl: string | null;
    isPrivate: boolean;
  }[];
  required: {
    docType: string;
    uploaded: { id: string }[];
    missing: { id: string }[];
  }[];
}

interface BackendChecklist {
  items: {
    id: string;
    title: string;
    assigneeMemberId: string | null;
    /** An "everyone" item is done once everyone coming has ticked it. */
    isDone: boolean;
    sortOrder: number;
    forEveryone: boolean;
    doneByMe?: boolean;
    outOf?: number;
    doneBy?: { id: string; name: string }[];
  }[];
}

interface BackendTemplate {
  id: string;
  title: string;
  description: string | null;
  items: number;
}

/* ---------- Mapping ---------- */

const VISIBILITIES: Record<BackendVisibility, DocVisibility> = {
  ALL_MEMBERS: "everyone",
  ORGANIZERS: "organizers",
};

const BACKEND_VISIBILITIES: Record<DocVisibility, BackendVisibility> = {
  everyone: "ALL_MEMBERS",
  organizers: "ORGANIZERS",
};

const FILE_TYPES: Record<BackendFileKind, FileType> = {
  PDF: "pdf",
  IMG: "img",
  DOC: "doc",
};

const FILE_KINDS: Record<FileType, BackendFileKind> = {
  pdf: "PDF",
  img: "IMG",
  doc: "DOC",
};

const toRoom = (room: BackendRooms["rooms"][number]): Room => ({
  id: room.id,
  name: room.name,
  type: room.roomType ?? "",
  pricePerNight: room.pricePerNight,
  beds: room.capacity,
  bookingRef: room.bookingRef ?? undefined,
  occupantIds: room.occupants.map((member) => member.id),
  checkIn: room.checkIn ? toDay(room.checkIn) : undefined,
  checkOut: room.checkOut ? toDay(room.checkOut) : undefined,
  fromBooking: room.offeringId !== null,
});

const toDocument = (
  doc: BackendDocuments["documents"][number],
): TripDocument => ({
  id: doc.id,
  name: doc.title,
  fileType: FILE_TYPES[doc.fileKind],
  url: doc.fileUrl,
  isPrivate: doc.isPrivate,
  docType: doc.docType,
  uploadedBy: doc.uploadedBy,
  ownerId: doc.ownerMemberId,
  ownerName: doc.ownerName,
  fileSize: doc.fileSize,
  addedAt: localDay(doc.createdAt),
  visibleTo: VISIBILITIES[doc.visibility],
  reported: doc.status === "REPORTED",
  report:
    doc.status === "REPORTED"
      ? {
          reason: doc.report?.reason ?? null,
          by: doc.report?.reportedBy ?? null,
        }
      : null,
});

/** The backend lists a type twice when it's been required twice. */
function toRequirements(required: BackendDocuments["required"]) {
  const byType = new Map(required.map((r) => [r.docType, r]));
  return [...byType.values()].map((r) => ({
    docType: r.docType,
    uploaded: r.uploaded.map((member) => member.id),
    missing: r.missing.map((member) => member.id),
  }));
}

const toChecklistItem = (
  item: BackendChecklist["items"][number],
): ChecklistItem => ({
  id: item.id,
  text: item.title,
  assigneeId: item.assigneeMemberId ?? undefined,
  done: item.isDone,
  everyone: item.forEveryone
    ? {
        doneByMe: item.doneByMe ?? false,
        doneBy: item.doneBy ?? [],
        outOf: item.outOf ?? 0,
      }
    : null,
});

/* ---------- Requests ---------- */

export interface RoomInput {
  name: string;
  /** Empty when there isn't one. */
  type: string;
  pricePerNight: number;
  beds: number;
  /** Who to put in a new room once it's added. */
  occupantIds?: string[];
  /** Its own stay, YYYY-MM-DD; both or neither. Neither is the whole trip. */
  checkIn?: string;
  checkOut?: string;
  /** A room type from a hotel booked through BRDRS, for a new room. */
  fromBooking?: { planId: string; offeringId: string };
}

/** A room type that can be added from a hotel on the itinerary. */
export interface RoomOption {
  planId: string;
  offeringId: string;
  hotel: string;
  name: string;
  bedType: string | null;
  sleeps: number | null;
  pricePerNight: number;
  /** The hotel's stated count, less this trip's; not live availability. */
  roomsLeft: number | null;
}

export interface SavedRoom {
  roomId: string;
  /** People who couldn't be put in the new room, by member id. */
  unplaced: string[];
}

export interface DocumentInput {
  name: string;
  fileType: FileType;
  /**
   * The key of a file uploaded as private. Each key can be attached once,
   * anywhere: upload the file again to use it somewhere else.
   */
  objectKey: string;
  /** In bytes. */
  fileSize: number;
  docType: string;
  visibleTo: DocVisibility;
  /** Whose it is, when an organizer uploads it for someone else. */
  ownerId?: string;
}

export interface ChecklistInput {
  text: string;
  assigneeId?: string;
  /** Each person ticks it for themselves. */
  forEveryone: boolean;
}

/**
 * One change at a time. An undefined `assigneeId` means no one. `done` on an
 * "everyone" item ticks it for you alone.
 */
export type ChecklistPatch =
  Pick<ChecklistItem, "done"> | { assigneeId: string | undefined };

export interface TemplateResult {
  added: number;
  /** Items that were already on the list. */
  skipped: number;
}

const roomUrl = (tripId: string, roomId: string, path = "") =>
  tripUrl(tripId, `/rooms/${encodeURIComponent(roomId)}${path}`);

const docUrl = (tripId: string, docId: string, path = "") =>
  tripUrl(tripId, `/documents/${encodeURIComponent(docId)}${path}`);

const itemUrl = (tripId: string, itemId: string) =>
  tripUrl(tripId, `/checklist/${encodeURIComponent(itemId)}`);

const toRoomBody = (input: RoomInput) => ({
  name: input.name,
  roomType: input.type || null,
  pricePerNight: input.pricePerNight,
  capacity: input.beds,
  // Saved as dates, so a plain day is enough.
  checkIn: input.checkIn,
  checkOut: input.checkOut,
});

/** Deletes something, or finds that someone else already has. */
async function remove(path: string) {
  try {
    await api.delete(path);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}

export const roomsService = {
  get: async (tripId: string): Promise<TripLogisticsParts["rooms"]> => {
    const data = await api.get<BackendRooms>(tripUrl(tripId, "/rooms"));
    return {
      rooms: data.rooms.map(toRoom),
      roomSplit: data.splitRoomCostByOccupants,
    };
  },

  /**
   * Returns the new room's id. From a booking, its type and price come from
   * the hotel.
   */
  create: async (tripId: string, input: RoomInput) => {
    const room = await api.post<{ id: string }>(tripUrl(tripId, "/rooms"), {
      ...toRoomBody(input),
      offeringId: input.fromBooking?.offeringId,
      itineraryItemId: input.fromBooking?.planId,
    });
    return room.id;
  },

  /** Room types of the hotels on the itinerary booked through BRDRS. */
  options: async (tripId: string): Promise<RoomOption[]> => {
    const { hotels } = await api.get<BackendRoomOptions>(
      tripUrl(tripId, "/rooms/options"),
    );
    return hotels.flatMap((hotel) =>
      hotel.roomTypes.map((type) => ({
        planId: hotel.planId,
        offeringId: type.offeringId,
        hotel: hotel.name,
        name: type.name,
        bedType: type.bedType,
        sleeps: type.sleeps,
        pricePerNight: type.pricePerNight,
        roomsLeft: type.roomsLeft,
      })),
    );
  },

  /**
   * Fails with a 400 if it'd sleep fewer people than are in it. Without its
   * own dates it goes back to the whole trip.
   */
  update: async (tripId: string, roomId: string, input: RoomInput) => {
    await api.patch(roomUrl(tripId, roomId), {
      ...toRoomBody(input),
      checkIn: input.checkIn ?? null,
      checkOut: input.checkOut ?? null,
    });
  },

  delete: (tripId: string, roomId: string) => remove(roomUrl(tripId, roomId)),

  /**
   * Moves someone in, out of any other room. Fails with a 409 if it's full,
   * and a 400 for someone who declined.
   */
  assign: async (tripId: string, roomId: string, memberId: string) => {
    await api.put(roomUrl(tripId, roomId, "/occupants"), { memberId });
  },

  unassign: async (tripId: string, memberId: string) => {
    await api.delete(
      tripUrl(tripId, `/rooms/assignments/${encodeURIComponent(memberId)}`),
    );
  },

  /** Adds each room's cost to its people's shares, or leaves it out. */
  setSplit: async (tripId: string, splitRoomCostByOccupants: boolean) => {
    await api.patch(tripUrl(tripId, "/rooms/settings"), {
      splitRoomCostByOccupants,
    });
  },
};

export const documentsService = {
  get: async (tripId: string): Promise<TripLogisticsParts["documents"]> => {
    const { settings, documents, required } = await api.get<BackendDocuments>(
      tripUrl(tripId, "/documents"),
    );
    return {
      documents: documents.map(toDocument),
      docSettings: {
        membersCanUpload: settings.membersCanUpload,
        defaultVisibility: VISIBILITIES[settings.defaultDocVisibility],
        required: [...new Set(settings.requiredDocTypes)],
        sensitive: settings.sensitiveDocTypes ?? [],
      },
      requirements: toRequirements(required),
    };
  },

  /**
   * Adds a privately uploaded file: yours, or `ownerId`'s. Passports, visas
   * and the trip's sensitive types are kept for organizers whatever
   * `visibleTo` says.
   */
  create: async (tripId: string, input: DocumentInput) => {
    await api.post(tripUrl(tripId, "/documents"), {
      title: input.name,
      objectKey: input.objectKey,
      fileKind: FILE_KINDS[input.fileType],
      fileSize: input.fileSize,
      docType: input.docType,
      visibility: BACKEND_VISIBILITIES[input.visibleTo],
      ownerMemberId: input.ownerId,
    });
  },

  setVisibility: async (
    tripId: string,
    docId: string,
    visibleTo: DocVisibility,
  ) => {
    await api.patch(docUrl(tripId, docId), {
      visibility: BACKEND_VISIBILITIES[visibleTo],
    });
  },

  /**
   * A link to open it with. A private file's works for about 5 minutes, so
   * ask for one each time it's opened.
   */
  link: async (tripId: string, docId: string) =>
    (await api.get<{ url: string | null }>(docUrl(tripId, docId, "/link"))).url,

  /**
   * Takes it off the trip. A private file is deleted too; an older public
   * one stays where it was uploaded.
   */
  delete: (tripId: string, docId: string) => remove(docUrl(tripId, docId)),

  dismissReport: async (tripId: string, docId: string) => {
    await api.post(docUrl(tripId, docId, "/review"), { remove: false });
  },

  /**
   * Required and sensitive names are turned into codes by the backend; one
   * with no letters or numbers left, or OTHER, is a 400.
   */
  updateSettings: async (tripId: string, patch: Partial<DocSettings>) => {
    await api.patch(tripUrl(tripId, "/documents/settings"), {
      membersCanUpload: patch.membersCanUpload,
      defaultDocVisibility:
        patch.defaultVisibility &&
        BACKEND_VISIBILITIES[patch.defaultVisibility],
      requiredDocTypes: patch.required,
      sensitiveDocTypes: patch.sensitive,
    });
  },

  /**
   * One request for every type. Each person is asked only for what they're
   * missing, and it fails when nobody is missing anything.
   */
  request: async (tripId: string, input: DocRequestInput) => {
    await api.post(tripUrl(tripId, "/documents/request"), {
      docTypes: input.docTypes,
      memberIds: input.memberIds,
      uploadBy: input.uploadBy ? endOfDay(input.uploadBy) : undefined,
      channels: input.channels.map((c) => c.toUpperCase()),
      message: input.message,
      repeatEveryDays: input.repeatEveryDays,
    });
  },
};

export const checklistService = {
  get: async (tripId: string): Promise<TripLogisticsParts["checklist"]> => {
    const { items } = await api.get<BackendChecklist>(
      tripUrl(tripId, "/checklist"),
    );
    // They come with finished items last, but shouldn't move when ticked.
    const ordered = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
    return { checklist: ordered.map(toChecklistItem) };
  },

  /** A 409 when the list already has an item by that name. */
  create: async (tripId: string, input: ChecklistInput) => {
    await api.post(tripUrl(tripId, "/checklist"), {
      title: input.text,
      assigneeMemberId: input.forEveryone ? null : (input.assigneeId ?? null),
      forEveryone: input.forEveryone,
    });
  },

  /** Ticking an "everyone" item ticks it for you alone. */
  update: async (
    tripId: string,
    item: ChecklistItem,
    patch: ChecklistPatch,
  ) => {
    if ("done" in patch && item.everyone) {
      await api.put(`${itemUrl(tripId, item.id)}/tick`, { done: patch.done });
      return;
    }
    await api.patch(
      itemUrl(tripId, item.id),
      "done" in patch
        ? { isDone: patch.done }
        : { assigneeMemberId: patch.assigneeId ?? null },
    );
  },

  delete: (tripId: string, itemId: string) => remove(itemUrl(tripId, itemId)),

  /** The lists BRDRS has published for any trip to use. */
  templates: async (): Promise<ChecklistTemplate[]> => {
    const templates = await api.get<BackendTemplate[]>(
      "/group-trips/checklist-templates",
    );
    return templates.map((template) => ({
      id: template.id,
      title: template.title,
      description: template.description ?? undefined,
      items: template.items,
    }));
  },

  /** Adds a template's items, except those already on the list. */
  applyTemplate: (tripId: string, templateId: string) =>
    api.post<TemplateResult>(tripUrl(tripId, "/checklist/from-template"), {
      templateId,
    }),
};
