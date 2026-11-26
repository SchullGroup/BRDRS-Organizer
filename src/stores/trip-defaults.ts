import type {
  Trip,
  TripLocalPart,
  TripLogisticsPart,
  TripRemotePart,
} from "@/types/trip";

/** What a trip has before anything is loaded, or added in this session. */
const EMPTY: TripLocalPart & TripLogisticsPart = {
  plans: [],
  polls: [],
  messages: [],
  pinnedMessageId: null,
  chatMuted: false,
  rooms: [],
  roomSplit: true,
  documents: [],
  docSettings: {
    membersCanUpload: true,
    defaultVisibility: "organizers",
    required: [],
  },
  requirements: [],
  docRequests: [],
  checklist: [],
  settlement: null,
  activity: [],
};

/** What a load brings, without any logistics changed while it was running. */
export type LoadedTrip = Omit<TripRemotePart, keyof TripLogisticsPart> &
  Partial<TripLogisticsPart>;

/** A freshly loaded trip, keeping what the load didn't bring. */
export const mergeTrip = (loaded: LoadedTrip, current?: Trip): Trip => ({
  ...EMPTY,
  ...current,
  ...loaded,
});
