/**
 * A trip's rooms, documents and checklist, from BRDRS-BACKEND's
 * /group-trips/:id routes.
 */
import { localDay } from "@/lib/format";
import { api, ApiError } from "@/services/api/client";
import { tripUrl } from "@/services/trips";
import type {
  ChecklistItem,
  ChecklistTemplate,
  DocSettings,
  DocVisibility,
  FileType,
  Room,
  TripDocument,
  TripLogisticsParts,
} from "@/types/trip";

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
    occupants: { id: string }[];
  }[];
}

interface BackendDocuments {
  settings: {
    membersCanUpload: boolean;
    defaultDocVisibility: BackendVisibility;
    requiredDocTypes: string[];
  };
  documents: {
    id: string;
    title: string;
    fileKind: BackendFileKind;
    docType: string;
    uploadedBy: string | null;
    visibility: BackendVisibility;
    status: "OK" | "PROTECTED" | "REPORTED";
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
    isDone: boolean;
    sortOrder: number;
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
  addedAt: localDay(doc.createdAt),
  visibleTo: VISIBILITIES[doc.visibility],
  reported: doc.status === "REPORTED",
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
}

export interface SavedRoom {
  roomId: string;
  /** People who couldn't be put in the new room, by member id. */
  unplaced: string[];
}

export interface DocumentInput {
  name: string;
  fileType: FileType;
  /** The key of a file uploaded as private. */
  objectKey: string;
  docType: string;
  visibleTo: DocVisibility;
}

export type ChecklistInput = Pick<ChecklistItem, "text" | "assigneeId">;

/** One change at a time. An undefined `assigneeId` means no one. */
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

  /** Returns the new room's id. */
  create: async (tripId: string, input: RoomInput) => {
    const room = await api.post<{ id: string }>(
      tripUrl(tripId, "/rooms"),
      toRoomBody(input),
    );
    return room.id;
  },

  /** Fails with a 400 if it'd sleep fewer people than are in it. */
  update: async (tripId: string, roomId: string, input: RoomInput) => {
    await api.patch(roomUrl(tripId, roomId), toRoomBody(input));
  },

  delete: (tripId: string, roomId: string) => remove(roomUrl(tripId, roomId)),

  /** Moves someone in, out of any other room. Fails with a 409 if it's full. */
  assign: async (tripId: string, roomId: string, memberId: string) => {
    await api.put(roomUrl(tripId, roomId, "/occupants"), { memberId });
  },

  unassign: async (tripId: string, memberId: string) => {
    await api.delete(
      tripUrl(tripId, `/rooms/assignments/${encodeURIComponent(memberId)}`),
    );
  },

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
      },
      requirements: toRequirements(required),
    };
  },

  /**
   * Adds a privately uploaded file. It always counts as your own document.
   * Passports and visas are kept for organizers whatever `visibleTo` says.
   */
  create: async (tripId: string, input: DocumentInput) => {
    await api.post(tripUrl(tripId, "/documents"), {
      title: input.name,
      objectKey: input.objectKey,
      fileKind: FILE_KINDS[input.fileType],
      docType: input.docType,
      visibility: BACKEND_VISIBILITIES[input.visibleTo],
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
   * Takes it off the trip. A private file is deleted too; a public one stays
   * where it was uploaded.
   */
  delete: (tripId: string, docId: string) => remove(docUrl(tripId, docId)),

  dismissReport: async (tripId: string, docId: string) => {
    await api.post(docUrl(tripId, docId, "/review"), { remove: false });
  },

  updateSettings: async (tripId: string, patch: Partial<DocSettings>) => {
    await api.patch(tripUrl(tripId, "/documents/settings"), {
      membersCanUpload: patch.membersCanUpload,
      defaultDocVisibility:
        patch.defaultVisibility &&
        BACKEND_VISIBILITIES[patch.defaultVisibility],
      requiredDocTypes: patch.required,
    });
  },

  /**
   * Returns how many people were asked: it skips anyone who has uploaded one
   * or has no account.
   */
  request: async (tripId: string, docType: string, memberIds: string[]) => {
    const { requested } = await api.post<{ requested: number }>(
      tripUrl(tripId, "/documents/request"),
      { docType, memberIds },
    );
    return requested;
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

  create: async (tripId: string, input: ChecklistInput) => {
    await api.post(tripUrl(tripId, "/checklist"), {
      title: input.text,
      assigneeMemberId: input.assigneeId ?? null,
    });
  },

  update: async (tripId: string, itemId: string, patch: ChecklistPatch) => {
    await api.patch(
      itemUrl(tripId, itemId),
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
