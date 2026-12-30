/* Sample events for the organiser tools.
   TODO(backend): replace the whole file with the events API. Names, prices, people and counts are placeholders. */
import { blank, makePage, plainBadge, plainSurvey } from "./blank";
import { band, fill } from "./make";
import { spread } from "./marketing/sample";
import { PHOTOS } from "./media";
import * as summitParts from "./samples/harmattan";
import * as socaParts from "./samples/soca";
import type { Ev, MasSection, PageDesign, Tier } from "./types";

const tier = (
  t: Partial<Tier> & Pick<Tier, "id" | "name" | "price" | "capacity" | "days">,
): Tier => ({
  about: "",
  people: 1,
  perOrder: 8,
  opens: null,
  closes: null,
  paused: false,
  ...t,
});

/* ---------- Soca Sunrise ---------- */
const sections: MasSection[] = [
  {
    id: "gold",
    name: "First Light",
    about: "Gold on gold, for the front of the band",
    img: PHOTOS.goldCarnival,
    open: true,
    tiers: [
      {
        id: "front",
        name: "Frontline",
        includes: "Full headpiece and back feathers",
        price: 6800,
        deposit: 1500,
        stock: { XS: 3, S: 8, M: 10, L: 7, XL: 4 },
      },
      {
        id: "mid",
        name: "Midline",
        includes: "Smaller headpiece, no back feathers",
        price: 4600,
        deposit: 1500,
        stock: { XS: 4, S: 12, M: 16, L: 12, XL: 6, "2XL": 4, "3XL": 2 },
      },
    ],
  },
  {
    id: "green",
    name: "Canefield",
    about: "Neon green, and hard to lose in a crowd",
    img: PHOTOS.greenDance,
    open: true,
    tiers: [
      {
        id: "mid",
        name: "Midline",
        includes: "Crown, tulle skirt and wristbands",
        price: 4200,
        deposit: 1200,
        stock: { S: 12, M: 16, L: 12, XL: 6 },
      },
      {
        id: "back",
        name: "Backline",
        includes: "Crown and wristbands with your own shorts",
        price: 2900,
        deposit: 1200,
        stock: { XS: 4, S: 14, M: 20, L: 16, XL: 10, "2XL": 6, "3XL": 3 },
      },
    ],
  },
  {
    id: "macaw",
    name: "Macaw",
    about: "Every colour at once",
    img: PHOTOS.paint,
    open: true,
    tiers: [
      {
        id: "front",
        name: "Frontline",
        includes: "Full headpiece and shoulder feathers",
        price: 7200,
        deposit: 1500,
        stock: { XS: 3, S: 8, M: 9, L: 6, XL: 4 },
      },
    ],
  },
];

const soca = blank({
  id: "soca-sunrise",
  name: "Soca Sunrise",
  kind: "Fete",
  host: "Poui Tree Fetes",
  world: "mash",
  currency: "TTD",
  status: "onsale",
  start: "2027-02-06T03:00",
  end: "2027-02-06T09:00",
  city: "Port of Spain",
  venue: "Poui Tree Grounds",
  address: "Hillside Road, St Ann’s, Port of Spain",
  at: [10.6805, -61.5012],
  cover: PHOTOS.road,
  blurb: "Come in the dark. Leave in the light.",
  age: "18",
  ageNote: "Bring photo ID, even if you’re clearly not eighteen.",
  mas: true,
  gates: ["Main gate", "Cooler lane"],
  rooms: ["Main stage", "Under the tree"],
  tiers: [
    tier({
      id: "early",
      name: "Early bird",
      about: "One person, in by 4am",
      price: 350,
      capacity: 250,
      perOrder: 4,
      closes: "2026-12-05",
      days: ["2027-02-06"],
    }),
    tier({
      id: "general",
      name: "General",
      about: "One person, in any time before 5am",
      price: 500,
      capacity: 700,
      days: ["2027-02-06"],
    }),
    tier({
      id: "crew",
      name: "Cooler crew of 6",
      about: "Six people, one cooler, one shady spot",
      price: 2700,
      capacity: 40,
      people: 6,
      perOrder: 2,
      days: ["2027-02-06"],
    }),
  ],
  promos: [
    {
      code: "POUI10",
      kind: "percent",
      off: 10,
      tiers: ["general"],
      limit: 100,
      used: 0,
      ends: "2027-01-31",
      on: true,
    },
    {
      code: "BANDFAMILY",
      kind: "amount",
      off: 50,
      tiers: ["general"],
      limit: null,
      used: 0,
      ends: null,
      on: true,
    },
    {
      code: "XMAS",
      kind: "percent",
      off: 20,
      tiers: ["general"],
      limit: 50,
      used: 0,
      ends: "2026-12-26",
      on: false,
    },
  ],
  holds: [
    { id: "h1", tier: "general", count: 40, who: "Radio giveaway" },
    { id: "h2", tier: "crew", count: 4, who: "Sponsors" },
  ],
  waiting: [
    {
      id: "w1",
      name: "Kerry-Ann Moses",
      email: "kerryann@example.com",
      tier: "early",
      count: 2,
      joined: "2026-12-06",
      state: "waiting",
    },
    {
      id: "w2",
      name: "Dexter Paul",
      email: "dexter@example.com",
      tier: "early",
      count: 1,
      joined: "2026-12-08",
      state: "waiting",
    },
    {
      id: "w3",
      name: "Shivani Maharaj",
      email: "shivani@example.com",
      tier: "early",
      count: 4,
      joined: "2026-12-11",
      state: "offered",
    },
    {
      id: "w4",
      name: "Ruth Olatunde",
      email: "ruth@example.com",
      tier: "early",
      count: 2,
      joined: "2026-12-15",
      state: "bought",
    },
    {
      id: "w5",
      name: "Miguel Sandy",
      email: "miguel@example.com",
      tier: "early",
      count: 2,
      joined: "2026-12-19",
      state: "waiting",
    },
  ],
  sections,
  balanceDue: "2027-01-15",
  band: {
    sizes: ["XS", "S", "M", "L", "XL", "2XL", "3XL"],
    sizesBy: "2027-01-08",
    depositBack: false,
  },
  people: [
    ...socaParts.people,
    {
      id: "tide",
      name: "Selector Tide",
      role: "DJ, last hour",
      about: "",
      bill: 3,
      state: "invited",
    },
  ],
  sessions: socaParts.sessions,
  stands: [
    ...socaParts.stands.map((s) =>
      s.id === "bake" ? { ...s, state: "unpaid" as const } : s,
    ),
    {
      id: "ice",
      name: "Snow Cone Sam",
      sells: "Drink",
      contact: "snowcone@example.com",
      stand: null,
      fee: 1200,
      state: "asked",
    },
  ],
  places: socaParts.places,
  plan: socaParts.plan,
  merch: socaParts.merch,
  news: [
    {
      id: "n1",
      title: "Early bird has gone",
      body: "Every early bird ticket is sold. General is open, and you can still come in any time before 5am.",
      to: "everyone",
      by: ["push"],
      at: "2026-12-05T10:00",
      state: "sent",
      reach: 268,
      opened: 197,
    },
    {
      id: "n2",
      title: "Your costume balance",
      body: "Your balance is due on Fri 15 Jan. You can pay it from your trip.",
      to: "owing",
      by: ["push", "email"],
      at: "2027-01-08T09:00",
      state: "scheduled",
      reach: 0,
      opened: 0,
    },
  ],
  team: [
    {
      id: "me",
      name: "Zainab Musa",
      email: "zainab@example.com",
      role: "owner",
      state: "active",
    },
    {
      id: "t2",
      name: "Andre Phillip",
      email: "andre@example.com",
      role: "manager",
      state: "active",
    },
    {
      id: "t3",
      name: "Candice Ramdeen",
      email: "candice@example.com",
      role: "finance",
      state: "active",
    },
    {
      id: "t4",
      name: "Leon Charles",
      email: "leon@example.com",
      role: "marketing",
      state: "invited",
    },
  ],
  door: [
    {
      id: "d1",
      name: "Kezia Thomas",
      phone: "+1 868 555 0142",
      gate: "Main gate",
      state: "ready",
      scans: 0,
    },
    {
      id: "d2",
      name: "Rohan Bailey",
      phone: "+1 868 555 0177",
      gate: "Cooler lane",
      state: "invited",
      scans: 0,
    },
    {
      id: "d3",
      name: "Cooler lane team",
      phone: "",
      gate: "Cooler lane",
      state: "ready",
      scans: 0,
      pin: {
        code: "731604",
        from: null,
        until: "2027-02-06T09:00",
        phones: [],
      },
    },
  ],
});
const socaPage: PageDesign = {
  ...makePage(soca),
  accent: "#ffc21f",
  paper: "#0b0508",
  glow: ["#ff5a1f", "#ff2f7d"],
  about:
    "A dawn fete on the grass below the hills. Gates open at three, the sun joins us just before half past six, and you’re eating doubles by nine. Bring a cooler, bring your people, wear shoes you don’t love.",
  notes: socaParts.notes,
  order: [
    "people",
    "programme",
    "band",
    "map",
    "tickets",
    "merch",
    "vendors",
    "updates",
    "stay",
    "survey",
    "meet",
    "badge",
  ],
  off: ["meet", "badge"],
  names: {
    programme: "Night to day",
    map: "Grounds",
    vendors: "Food and drink",
  },
};
soca.page = { saved: socaPage, live: socaPage, at: "2026-12-21" };

/* ---------- Harmattan Summit 2027 ---------- */
const summitDays = ["2027-01-21", "2027-01-22", "2027-01-23"];
const summit = blank({
  id: "harmattan-summit",
  name: "Harmattan Summit 2027",
  kind: "Summit",
  host: "Kola Events",
  world: "detty",
  currency: "NGN",
  status: "onsale",
  start: "2027-01-21T09:00",
  end: "2027-01-23T20:00",
  city: "Lagos",
  venue: "The Lagoon Exchange",
  address: "Lagoon Road, Victoria Island, Lagos",
  at: [6.4312, 3.4245],
  cover: PHOTOS.balcony,
  blurb:
    "Three days on how Africa trades, makes things and tells its own story.",
  age: "all",
  ageNote: "",
  gates: ["Front gate", "Terrace doors"],
  rooms: ["Main stage", "Culture room", "Workshop"],
  tiers: [
    tier({
      id: "summit",
      name: "Summit pass",
      about: "All three days, with lunch",
      price: 85000,
      capacity: 600,
      perOrder: 6,
      days: summitDays,
    }),
    tier({
      id: "student",
      name: "Student pass",
      about: "All three days. Bring your student ID",
      price: 25000,
      capacity: 120,
      perOrder: 1,
      days: summitDays,
    }),
    tier({
      id: "dinner",
      name: "Founder dinner",
      about: "Fri 22 Jan, 7pm. One long table",
      price: 60000,
      capacity: 60,
      perOrder: 2,
      days: ["2027-01-22"],
    }),
  ],
  promos: [
    {
      code: "KOLA10",
      kind: "percent",
      off: 10,
      tiers: ["summit"],
      limit: 150,
      used: 0,
      ends: "2027-01-10",
      on: true,
    },
    {
      code: "OCTOBER",
      kind: "percent",
      off: 20,
      tiers: ["summit"],
      limit: null,
      used: 0,
      ends: "2026-10-31",
      on: false,
    },
  ],
  holds: [
    { id: "h1", tier: "dinner", count: 12, who: "Speakers" },
    { id: "h2", tier: "summit", count: 30, who: "Sponsor guests" },
  ],
  people: [
    ...summitParts.people,
    {
      id: "sena",
      name: "Sena Agbeko",
      role: "Architect",
      about: "Builds for heat, wind and dust.",
      bill: 3,
      state: "invited",
    },
  ],
  sessions: summitParts.sessions,
  stands: [
    ...summitParts.stands.map((s) =>
      s.id === "roots" ? { ...s, state: "unpaid" as const } : s,
    ),
    {
      id: "zobo",
      name: "Zobo Works",
      sells: "Food",
      contact: "zobo@example.com",
      stand: null,
      fee: 60000,
      state: "asked",
    },
    {
      id: "palm",
      name: "Palm Press",
      sells: "Craft",
      contact: "palm@example.com",
      stand: null,
      fee: 60000,
      state: "invited",
    },
  ],
  places: summitParts.places,
  plan: summitParts.plan,
  merch: summitParts.merch,
  news: [
    {
      id: "n1",
      title: "The programme is up",
      body: "Three days, three rooms. Save the sessions you want and we’ll remind you before each one.",
      to: "everyone",
      by: ["push", "email"],
      at: "2026-12-14T09:00",
      state: "sent",
      reach: 341,
      opened: 262,
    },
    {
      id: "n2",
      title: "Student passes: bring your card",
      body: "We check student IDs at the front gate on your first day.",
      to: "student",
      by: ["email"],
      at: null,
      state: "draft",
      reach: 0,
      opened: 0,
    },
  ],
  networking: {
    on: true,
    requests: true,
    messages: true,
    scan: true,
    who: "passes",
    places: ["Long tables", "Coffee bar", "Terrace steps"],
    slot: 20,
    joined: 146,
    meetings: 58,
  },
  badge: { ...plainBadge, back: "programme" },
  survey: {
    ...plainSurvey,
    on: true,
    questions: [
      {
        id: "q1",
        kind: "stars",
        ask: "How was the summit overall?",
        options: [],
      },
      {
        id: "q2",
        kind: "choice",
        ask: "Which session will you still be thinking about next week?",
        options: [
          "The border is the business",
          "Who owns the pattern?",
          "From farm to flight",
          "Say it in one minute",
          "Something else",
        ],
      },
      {
        id: "q3",
        kind: "text",
        ask: "Who should speak next year?",
        options: [],
      },
    ],
  },
  team: [
    {
      id: "me",
      name: "Zainab Musa",
      email: "zainab@example.com",
      role: "owner",
      state: "active",
    },
    {
      id: "t2",
      name: "Chidi Balogun",
      email: "chidi@example.com",
      role: "manager",
      state: "active",
    },
    {
      id: "t3",
      name: "Efua Osei",
      email: "efua@example.com",
      role: "marketing",
      state: "active",
    },
  ],
  door: [
    {
      id: "d1",
      name: "Tobi Umeh",
      phone: "+234 800 555 0110",
      gate: "Front gate",
      state: "invited",
      scans: 0,
    },
  ],
});
const summitPage: PageDesign = {
  ...makePage(summit),
  accent: "#8f0d1f",
  paper: "#e7e8ea",
  glow: ["#c9223a", "#e8837a"],
  look: "light",
  layout: "split",
  corner: "crisp",
  focus: "58% 42%",
  title: "Harmattan Summit",
  about:
    "Founders, growers, artists and the people who move goods across borders, in one building by the lagoon. Mornings are for talks. Afternoons are for working things out. Evenings are for supper.",
  notes: summitParts.notes,
  order: [
    "programme",
    "people",
    "map",
    "tickets",
    "meet",
    "badge",
    "vendors",
    "updates",
    "merch",
    "stay",
    "survey",
    "band",
  ],
  off: ["band"],
  names: { people: "Speakers", vendors: "Exhibitors", merch: "Shop" },
};
summit.page = { saved: summitPage, live: summitPage, at: "2026-12-14" };

/* ---------- Tonight ---------- */
const market = blank({
  id: "palmwine-night-market",
  name: "Palmwine Night Market",
  kind: "Vendor market",
  host: "Kola Events",
  currency: "NGN",
  status: "live",
  start: "2026-12-28T17:00",
  end: "2026-12-28T23:30",
  city: "Lagos",
  venue: "Breeze Yard",
  address: "Lekki Phase 1, Lagos, Nigeria",
  at: [6.4474, 3.4723],
  cover: PHOTOS.supper,
  blurb: "Thirty cooks, one long yard and a highlife band under the lights.",
  age: "all",
  gates: ["Street gate", "Yard gate"],
  rooms: ["Yard stage"],
  tiers: [
    tier({
      id: "entry",
      name: "Entry",
      about: "Walk in from 5pm",
      price: 5000,
      capacity: 480,
      days: ["2026-12-28"],
    }),
    tier({
      id: "table",
      name: "Table for 4",
      about: "Your own table until close",
      price: 40000,
      capacity: 30,
      people: 4,
      perOrder: 2,
      days: ["2026-12-28"],
    }),
  ],
  people: [
    {
      id: "p1",
      name: "The Evening Highlifers",
      role: "Live band",
      about: "Two sets.",
      bill: 1,
      state: "confirmed",
    },
    {
      id: "p2",
      name: "DJ Garri",
      role: "DJ",
      about: "Between the sets.",
      bill: 2,
      state: "confirmed",
    },
  ],
  sessions: [
    {
      id: "s1",
      day: "2026-12-28",
      start: "18:30",
      end: "19:30",
      title: "The Evening Highlifers, first set",
      about: "",
      room: "Yard stage",
      people: ["p1"],
    },
    {
      id: "s2",
      day: "2026-12-28",
      start: "21:00",
      end: "22:15",
      title: "The Evening Highlifers, second set",
      about: "",
      room: "Yard stage",
      people: ["p1"],
    },
  ],
  stands: [
    {
      id: "v1",
      name: "Suya on the Corner",
      sells: "Suya",
      contact: "suya@example.com",
      stand: "1",
      fee: 45000,
      state: "confirmed",
    },
    {
      id: "v2",
      name: "Amala Room",
      sells: "Amala and ewedu",
      contact: "amala@example.com",
      stand: "2",
      fee: 45000,
      state: "confirmed",
    },
    {
      id: "v3",
      name: "Small Chops Lab",
      sells: "Puff-puff and samosas",
      contact: "chops@example.com",
      stand: "3",
      fee: 45000,
      state: "confirmed",
    },
  ],
  places: [
    {
      id: "gate",
      kind: "way",
      name: "Street gate",
      x: 16,
      y: 108,
      w: 0,
      h: 0,
      how: "On the main road.",
    },
    {
      id: "yard",
      kind: "way",
      name: "Yard gate",
      x: 86,
      y: 104,
      w: 0,
      h: 0,
      how: "Round the back, by the parking.",
    },
    {
      id: "stage",
      kind: "stage",
      name: "Yard stage",
      x: 50,
      y: 16,
      w: 40,
      h: 16,
      how: "At the far end.",
    },
    {
      id: "cooks",
      kind: "food",
      name: "Cooks' row",
      x: 50,
      y: 58,
      w: 64,
      h: 14,
      how: "Down the middle of the yard.",
    },
  ],
  door: [
    {
      id: "d1",
      name: "Seun Ojo",
      phone: "+234 800 555 0121",
      gate: "Street gate",
      state: "scanning",
      scans: 141,
    },
    {
      id: "d2",
      name: "Ngozi Eze",
      phone: "+234 800 555 0122",
      gate: "Street gate",
      state: "scanning",
      scans: 96,
    },
    {
      id: "d3",
      name: "Jamal Bello",
      phone: "+234 800 555 0123",
      gate: "Yard gate",
      state: "scanning",
      scans: 118,
    },
    {
      id: "d4",
      name: "Street gate helpers",
      phone: "",
      gate: "Street gate",
      state: "scanning",
      scans: 0,
      pin: {
        code: "482915",
        from: "2026-12-28T16:00",
        until: "2026-12-28T23:30",
        phones: [
          { id: "a1", name: "Bisi", scans: 0, last: null },
          { id: "a2", name: "Kunle", scans: 0, last: null },
        ],
      },
    },
  ],
});
market.page.saved = {
  ...market.page.saved,
  about:
    "Smoke, jollof and palm wine in one yard. Come hungry, bring cash for tips, and stay for the second set.",
};
market.page.live = market.page.saved;

/* ---------- Drafts ---------- */
const panYard = blank({
  id: "pan-yard-sessions",
  name: "Pan Yard Sessions",
  kind: "Concert",
  host: "Poui Tree Fetes",
  world: "mash",
  currency: "TTD",
  start: "2027-03-13T18:00",
  end: "2027-03-13T23:00",
  city: "Port of Spain",
  cover: PHOTOS.blockParty,
  blurb: "One steelpan band, one yard, no stage.",
  people: [
    {
      id: "p1",
      name: "The Pan Yard Nine",
      role: "Steelpan",
      about: "",
      bill: 1,
      state: "invited",
    },
  ],
});
const untitled = blank({
  id: "lagos-supper-table",
  name: "Lagos Supper Table",
  kind: "Food and drink",
  city: "Lagos",
  cover: PHOTOS.skewers,
});

/* ---------- Finished and cancelled ---------- */
const blockParty = blank({
  id: "first-rain-block-party",
  name: "First Rain Block Party",
  kind: "Party",
  host: "Kola Events",
  currency: "GHS",
  status: "finished",
  start: "2026-10-24T16:00",
  end: "2026-10-24T23:30",
  city: "Accra",
  venue: "Osu Back Lot",
  address: "Osu, Accra, Ghana",
  at: [5.5571, -0.1818],
  cover: PHOTOS.grownDisco,
  blurb: "The street closes, the speakers come out.",
  gates: ["Street gate", "Back lot"],
  tiers: [
    tier({
      id: "early",
      name: "Early bird",
      price: 120,
      capacity: 150,
      closes: "2026-09-20",
      days: ["2026-10-24"],
    }),
    tier({
      id: "entry",
      name: "Entry",
      price: 180,
      capacity: 450,
      days: ["2026-10-24"],
    }),
  ],
  merch: [
    {
      id: "t1",
      name: "First Rain tee",
      note: "",
      art: "tee",
      price: 150,
      colours: [{ name: "Violet", hex: "#8b3dff" }],
      stock: 90,
      sold: 90,
      sizes: ["S", "M", "L"],
      on: false,
    },
  ],
  survey: {
    on: true,
    after: "1d",
    questions: plainSurvey.questions,
    answers: {
      sent: 484,
      replies: 171,
      tally: { q1: [94, 51, 18, 6, 2], q2: [139, 26, 6] },
      notes: [
        {
          question: "q3",
          text: "More water points near the back lot, please.",
        },
        {
          question: "q3",
          text: "Start the band earlier. We only caught two songs.",
        },
        {
          question: "q3",
          text: "Keep the street food line exactly as it was.",
        },
      ],
    },
  },
  payouts: [
    {
      id: "o1",
      amount: 60000,
      label: "First payout",
      state: "sent",
      on: "2026-10-30",
    },
    {
      id: "o2",
      amount: 43140,
      label: "Final payout",
      state: "sent",
      on: "2026-11-09",
    },
  ],
});
blockParty.page.live = blockParty.page.saved;

const harbour = blank({
  id: "harbour-lights",
  name: "Harbour Lights",
  kind: "Party",
  host: "Kola Events",
  status: "cancelled",
  start: "2026-11-28T20:00",
  end: "2026-11-29T03:00",
  city: "Lagos",
  venue: "Pier Four",
  address: "Apapa, Lagos, Nigeria",
  at: [6.4433, 3.3702],
  cover: PHOTOS.rooftop,
  blurb: "A dance floor on the water.",
  tiers: [
    tier({
      id: "entry",
      name: "Entry",
      price: 20000,
      capacity: 300,
      days: ["2026-11-28"],
    }),
  ],
  change: {
    was: null,
    reason: "The pier closed for repairs",
    refundsUntil: null,
  },
});

Object.assign(
  soca,
  fill(soca, {
    seed: 7,
    prefix: "SUN",
    sold: { early: 250, general: 286, crew: 27 },
    free: { general: 18 },
    from: [
      ["Port of Spain", 38],
      ["New York", 17],
      ["London", 14],
      ["Toronto", 13],
      ["Miami", 9],
      ["Bridgetown", 6],
      ["Kingston", 4],
    ],
    opened: "2026-11-06",
    promo: { code: "POUI10", tier: "general" },
  }),
  { masquerade: band(sections, [12, 45, 0], 21) },
);
Object.assign(
  summit,
  fill(summit, {
    seed: 11,
    prefix: "HAR",
    sold: { summit: 268, student: 80, dinner: 42 },
    free: { summit: 14 },
    from: [
      ["Lagos", 41],
      ["London", 19],
      ["Accra", 12],
      ["Houston", 9],
      ["Nairobi", 8],
      ["Johannesburg", 6],
      ["Toronto", 5],
    ],
    opened: "2026-10-12",
    promo: { code: "KOLA10", tier: "summit" },
  }),
);
Object.assign(
  market,
  fill(market, {
    seed: 5,
    prefix: "PAL",
    sold: { entry: 402, table: 22 },
    free: { entry: 24 },
    from: [
      ["Lagos", 78],
      ["Abuja", 8],
      ["London", 8],
      ["Accra", 6],
    ],
    opened: "2026-12-01",
    arrived: { share: 0.7, from: 17 * 60, to: 20 * 60 + 40 },
  }),
);
Object.assign(
  blockParty,
  fill(blockParty, {
    seed: 3,
    prefix: "RAI",
    sold: { early: 150, entry: 398 },
    free: { entry: 22 },
    from: [
      ["Accra", 66],
      ["London", 14],
      ["Lagos", 12],
      ["Kumasi", 8],
    ],
    opened: "2026-08-31",
    until: "2026-10-24",
    arrived: { share: 0.86, from: 16 * 60, to: 21 * 60 + 30 },
  }),
);
{
  const f = fill(harbour, {
    seed: 9,
    prefix: "HBL",
    sold: { entry: 96 },
    free: {},
    from: [
      ["Lagos", 80],
      ["London", 20],
    ],
    opened: "2026-10-20",
    until: "2026-11-18",
  });
  harbour.orders = f.orders.map((o) =>
    o.state === "paid" ? { ...o, state: "refunded", refunded: o.total } : o,
  );
  harbour.guests = f.guests.map((g) => ({ ...g, state: "refunded" }));
}

// Refund requests waiting for an answer.
const ask = (e: Ev, at: number, why: string) => {
  const o = e.orders.filter((x) => x.state === "paid" && !x.free)[at];
  if (o) o.asked = why;
};
ask(soca, 6, "My flight now lands on the Sunday.");
ask(soca, 31, "I bought General twice by mistake.");
ask(summit, 12, "My visa won’t come through in time.");
for (const e of [soca, summit])
  for (const p of e.promos)
    p.used ||= e.orders.filter((o) => o.promo === p.code).length;
for (const h of market.door) h.scans = 0;
market.guests.forEach((g, i) => {
  const came = Object.values(g.in)[0];
  if (!came) return;
  // Two people share the PIN on the street gate, so four phones split it.
  const n = i % 4;
  const hand = came.gate === "Yard gate" ? 2 : n < 2 ? n : 3;
  market.door[hand].scans++;
  const phone = market.door[hand].pin?.phones[n - 2];
  if (!phone) return;
  phone.scans++;
  if (came.at > (phone.last ?? "")) phone.last = came.at;
});

// Which orders came through a tracking link, or someone selling for them.
soca.marketing = spread(soca, {
  seed: 19,
  links: [
    {
      name: "Instagram bio",
      where: "Instagram",
      code: "instagram-bio",
      pull: 13,
      rate: 0.052,
    },
    {
      name: "Band WhatsApp groups",
      where: "WhatsApp",
      code: "band-whatsapp",
      pull: 9,
      rate: 0.14,
    },
    {
      name: "Flyer at the launch",
      where: "Poster or flyer",
      code: "launch-flyer",
      pull: 4,
      rate: 0.081,
    },
    {
      name: "Breakfast show",
      where: "Radio",
      code: "breakfast-show",
      pull: 3,
      rate: 0.027,
      off: true,
    },
  ],
  sellers: [
    {
      name: "Jerome Charles",
      kind: "promoter",
      code: "jerome",
      pay: { per: "ticket", amount: 25 },
      pull: 9,
      rate: 0.11,
      settled: ["2026-12-12"],
    },
    {
      name: "Renee Pierre",
      kind: "host",
      code: "renee",
      pay: { per: "none", amount: 0 },
      pull: 5,
      rate: 0.093,
    },
    {
      name: "Otis Bailey",
      kind: "promoter",
      code: "otis",
      pay: { per: "share", amount: 5 },
      pull: 3,
      rate: 0.064,
      state: "paused",
    },
    {
      name: "Carla Joseph",
      kind: "promoter",
      code: "carla",
      pay: { per: "ticket", amount: 25 },
      state: "invited",
    },
  ],
  ads: { meta: "123456789012345" },
});
summit.marketing = spread(summit, {
  seed: 23,
  links: [
    {
      name: "Speakers’ posts",
      where: "LinkedIn",
      code: "speakers",
      pull: 17,
      rate: 0.046,
    },
    {
      name: "Monthly newsletter",
      where: "Email",
      code: "newsletter",
      pull: 12,
      rate: 0.12,
    },
  ],
  sellers: [
    {
      name: "Yinka Osei",
      kind: "promoter",
      code: "yinka",
      pay: { per: "ticket", amount: 4000 },
      pull: 6,
      rate: 0.087,
      settled: ["2026-11-30"],
    },
  ],
});
market.marketing = spread(market, {
  seed: 29,
  links: [
    {
      name: "Instagram stories",
      where: "Instagram",
      code: "stories",
      pull: 21,
      rate: 0.074,
    },
    {
      name: "WhatsApp broadcast",
      where: "WhatsApp",
      code: "broadcast",
      pull: 16,
      rate: 0.17,
    },
  ],
  sellers: [
    {
      name: "Temi Nwosu",
      kind: "host",
      code: "temi",
      pay: { per: "ticket", amount: 500 },
      pull: 8,
      rate: 0.1,
    },
  ],
});
blockParty.marketing = spread(blockParty, {
  seed: 31,
  links: [
    {
      name: "Instagram bio",
      where: "Instagram",
      code: "instagram-bio",
      pull: 18,
      rate: 0.058,
      off: true,
    },
  ],
  sellers: [
    {
      name: "Adwoa Danso",
      kind: "promoter",
      code: "adwoa",
      pay: { per: "ticket", amount: 10 },
      pull: 12,
      rate: 0.13,
      settled: ["2026-09-30", "2026-10-28"],
    },
  ],
});

// Shirts sold, split across the sizes they come in.
for (const e of [soca, summit, market, blockParty])
  for (const m of e.merch) {
    if (!m.sizes.length || !m.sold) continue;
    const pull: Record<string, number> = { S: 3, M: 5, L: 5, XL: 3, "2XL": 1 };
    const all = m.sizes.reduce((n, z) => n + (pull[z] ?? 1), 0);
    let rest = m.sold;
    m.bySize = {};
    m.sizes.forEach((z, i) => {
      const n =
        i === m.sizes.length - 1
          ? rest
          : Math.round((m.sold * (pull[z] ?? 1)) / all);
      rest -= n;
      m.bySize![z] = n;
    });
  }

// Who bought each thing in the shop: people with a ticket. What's sold for a party that's over has been picked up.
for (const e of [soca, summit, market, blockParty]) {
  const paid = e.orders.filter((o) => o.state === "paid" && !o.free);
  if (!paid.length) continue;
  e.merch.forEach((m, at) => {
    const sizes = Object.entries(m.bySize ?? {}).flatMap(([z, n]) =>
      Array<string>(n).fill(z),
    );
    m.sales = Array.from({ length: m.sold }, (_, i) => {
      const { buyer, email } = paid[(i * 7 + at * 3) % paid.length];
      return {
        id: `${m.id}-${i + 1}`,
        name: buyer,
        email,
        size: sizes[(i * 11) % sizes.length] ?? null,
        collected:
          e === blockParty ? i % 15 !== 4 : e === market && i % 3 === 0,
      };
    });
  });
}

// Tonight, some of the people inside have called at the stands and gone to the first set.
{
  const here = market.guests.filter((g) => Object.keys(g.in).length);
  const some = (every: number, from: number) =>
    Object.fromEntries(
      here
        .filter((_, i) => i % every === 0)
        .map((g, i) => [
          g.code,
          `${String(from + Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}`,
        ]),
    );
  market.went = {
    "session:s1": some(3, 18),
    "stand:v1": some(4, 18),
    "stand:v2": some(6, 18),
    "stand:v3": some(9, 19),
  };
}

export const SAMPLES: Ev[] = [
  market,
  summit,
  soca,
  panYard,
  untitled,
  blockParty,
  harbour,
];
