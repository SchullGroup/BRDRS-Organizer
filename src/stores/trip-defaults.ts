import type {
  Trip,
  TripLocalPart,
  TripLogisticsPart,
  TripOverviewPart,
  TripRemotePart,
} from "@/types/trip";

/** What a trip has before anything is loaded, or added in this session. */
const EMPTY: TripLocalPart & TripLogisticsPart & TripOverviewPart = {
  chat: null,
  rooms: [],
  roomSplit: true,
  documents: [],
  docSettings: {
    membersCanUpload: true,
    defaultVisibility: "organizers",
    required: [],
    sensitive: [],
  },
  requirements: [],
  docRequests: [],
  checklist: [],
  settlement: null,
  activity: [],
  readiness: null,
  disputes: [],
  reminders: [],
  automaticReminders: [],
};

/**
 * What a load brings, without any logistics changed while it was running,
 * or the overview if it couldn't be loaded.
 */
export type LoadedTrip = Omit<
  TripRemotePart,
  keyof TripLogisticsPart | keyof TripOverviewPart
> &
  Partial<TripLogisticsPart & TripOverviewPart>;

/** A freshly loaded trip, keeping what the load didn't bring. */
export const mergeTrip = (loaded: LoadedTrip, current?: Trip): Trip => ({
  ...EMPTY,
  ...current,
  ...loaded,
});
