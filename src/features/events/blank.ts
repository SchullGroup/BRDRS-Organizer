import { slugify } from "./lib";
import { PHOTOS } from "./media";
import { mix } from "./skin";
import type {
  BadgeDesign,
  Ev,
  Networking,
  PageDesign,
  PageId,
  Survey,
} from "./types";

export const PAGES: Record<PageId, { name: string; what: string }> = {
  people: { name: "Line-up", what: "Speakers or performers" },
  programme: { name: "Programme", what: "What’s on, by day and room" },
  tickets: { name: "Tickets", what: "Prices and checkout" },
  map: { name: "Map", what: "The venue and how to get around it" },
  band: { name: "Play mas", what: "Sections and costumes" },
  merch: { name: "Merch", what: "Your shop" },
  vendors: { name: "Vendors", what: "Stalls and exhibitors" },
  meet: { name: "Meet people", what: "Networking directory" },
  badge: { name: "My badge", what: "Each person’s badge on their phone" },
  updates: { name: "Updates", what: "Your announcements" },
  survey: { name: "Survey", what: "Opens when the event ends" },
  stay: { name: "Where to stay", what: "BRDRS stays near the venue" },
};
/** These have a part of their own on the event's front page. The rest are in its menu. */
export const ON_FRONT: PageId[] = [
  "people",
  "programme",
  "tickets",
  "map",
  "band",
  "merch",
  "stay",
];

export const makePage = (
  e: Pick<Ev, "name" | "blurb" | "cover" | "world" | "mas">,
): PageDesign => ({
  ...mix(e.world === "mash" ? "#e0115f" : "#0b66f5", "dark"),
  layout: "full",
  corner: "soft",
  cover: e.cover,
  focus: "50% 40%",
  title: e.name,
  line: e.blurb,
  about: "",
  button: "Get tickets",
  notes: [],
  order: [
    "people",
    "tickets",
    "programme",
    "map",
    "band",
    "merch",
    "vendors",
    "meet",
    "badge",
    "updates",
    "stay",
    "survey",
  ],
  off: ["programme", "band", "merch", "vendors", "meet", "badge", "survey"],
  names: {},
});

export const PLAIN_PLAN = {
  ground: "M4 14Q4 4 14 4H86Q96 4 96 14V106Q96 116 86 116H14Q4 116 4 106Z",
  lines: "",
};
export const plainNetworking: Networking = {
  on: false,
  requests: true,
  messages: true,
  scan: true,
  who: "everyone",
  places: [],
  slot: 20,
  joined: 0,
  meetings: 0,
};
export const plainBadge: BadgeDesign = {
  size: "a6",
  accent: true,
  photo: false,
  company: true,
  code: true,
  days: true,
  back: "blank",
};
export const plainSurvey: Survey = {
  on: false,
  after: "1d",
  questions: [
    { id: "q1", kind: "stars", ask: "How was it overall?", options: [] },
    {
      id: "q2",
      kind: "choice",
      ask: "Would you come again?",
      options: ["Yes", "Maybe", "No"],
    },
    {
      id: "q3",
      kind: "text",
      ask: "What should we change next time?",
      options: [],
    },
  ],
  answers: null,
};

/** An event with nothing in it yet. Spread over what is known. */
export function blank(known: Partial<Ev> & Pick<Ev, "name">): Ev {
  const e: Ev = {
    id: slugify(known.name) || "event",
    kind: "Party",
    host: "Kola Events",
    world: "detty",
    currency: "NGN",
    status: "draft",
    start: null,
    end: null,
    city: "",
    venue: "",
    address: "",
    at: [6.4412, 3.4179],
    cover: PHOTOS.dj,
    blurb: "",
    age: "18",
    ageNote: "",
    mas: false,
    gates: ["Main gate"],
    rooms: ["Main stage"],
    tiers: [],
    promos: [],
    holds: [],
    waiting: [],
    waitOn: true,
    orders: [],
    guests: [],
    sections: [],
    masquerade: [],
    balanceDue: null,
    sessions: [],
    people: [],
    stands: [],
    places: [],
    plan: PLAIN_PLAN,
    merch: [],
    news: [],
    networking: plainNetworking,
    badge: plainBadge,
    survey: plainSurvey,
    team: [
      {
        id: "me",
        name: "Zainab Musa",
        email: "zainab@example.com",
        role: "owner",
        state: "active",
      },
    ],
    door: [],
    payouts: [],
    tell: { sale: false, milestone: true, soldOut: true, summary: true },
    page: { saved: {} as PageDesign, live: null, at: null },
    went: {},
    change: null,
    ...known,
  };
  if (!known.page) e.page = { saved: makePage(e), live: null, at: null };
  return e;
}
