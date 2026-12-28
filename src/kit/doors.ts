/** The ways into the BRDRS portals. "team" is the staff-only admin portal, so it never appears as a choice. */
export type DoorId = "business" | "trips" | "events" | "team";

export const DOORS: Record<
  DoorId,
  { title: string; note: string; line: string; img: string; video?: string }
> = {
  business: {
    title: "My business",
    note: "Bookings, payouts and listings for your hotel, restaurant, tours or shop.",
    line: "Open for the diaspora.",
    img: "/brand/sign-in/palm-pool.jpg",
  },
  trips: {
    title: "My group trip",
    note: "Who’s coming, who’s paid and who’s sharing a room.",
    line: "Get everyone there.",
    img: "/brand/sign-in/block-party.jpg",
  },
  events: {
    title: "My event",
    note: "Tickets, the guest list and everything on the night.",
    line: "From first ticket to last song.",
    img: "/brand/sign-in/night-out-poster.jpg",
    video: "/brand/sign-in/night-out.mp4",
  },
  team: {
    title: "BRDRS team",
    note: "",
    line: "Keep the trips moving.",
    img: "/brand/sign-in/landing-poster.jpg",
  },
};
export const PARTNER_DOORS = ["business", "trips", "events"] as const;
export type PartnerDoor = (typeof PARTNER_DOORS)[number];
