import apartment from "./media/apartment.jpg";
import arrivals from "./media/arrivals.jpg";
import carnival from "./media/carnival.jpg";
import hammock from "./media/hammock.jpg";
import hotel from "./media/hotel.jpg";
import party from "./media/party.jpg";
import table from "./media/table.jpg";
import { addDays, day, sharesBack, today } from "./lib";
import type { Can, Due, GroupTrip, Person, Template } from "./types";

// TODO(backend): all of this comes from the group trips API. Everyone here is invented. Dates near today are counted from today, so the late ones stay late.
const ago = (n: number) => addDays(today(), -n),
  soon = (n: number) => addDays(today(), n);
export const ALL_CAN: Can[] = ["invite", "plan", "money", "remind", "bookings"];

type Seed = Partial<Person> & Pick<Person, "id" | "name">;
const people = (share: number, dues: Due[], list: Seed[]): Person[] =>
  list.map((p) => ({
    contact: `${p.id}@example.com`,
    role: "member",
    share,
    paid: 0,
    dues,
    history: [],
    ...p,
  }));
const card = (on: string, amount: number) => ({ on, amount, how: "Card" });

const DUES: Due[] = [
  { on: ago(6), amount: 630 },
  { on: soon(18), amount: 1260 },
];
const THIRDS: Due[] = [
  { on: ago(40), amount: 630 },
  { on: ago(6), amount: 630 },
  { on: soon(18), amount: 630 },
];

const OLD_GIRLS: GroupTrip = {
  id: "carnival-old-girls",
  name: "Carnival with the Old Girls",
  place: "Port of Spain",
  start: "2027-02-05",
  end: "2027-02-10",
  status: "collecting",
  currency: "USD",
  img: carnival,
  fee: 1680,
  autoRemind: true,
  asked: [],
  people: people(1890, DUES, [
    {
      id: "you",
      name: "Zainab Musa",
      you: true,
      role: "organiser",
      paid: 1890,
      history: [card(ago(33), 1890)],
    },
    {
      id: "ngozi",
      name: "Ngozi Eze",
      role: "co",
      can: ["invite", "plan", "remind"],
      paid: 1890,
      history: [card(ago(30), 1890)],
    },
    {
      id: "kezia",
      name: "Kezia Alleyne",
      paid: 1890,
      history: [card(ago(21), 630), card(ago(9), 1260)],
    },
    {
      id: "simone",
      name: "Simone Pierre",
      bank: { amount: 1890, sent: ago(3), state: "waiting" },
    },
    {
      id: "renee",
      name: "Renée Baptiste",
      dues: THIRDS,
      onPlan: true,
      paid: 1260,
      history: [card(ago(41), 630), card(ago(7), 630)],
    },
    {
      id: "abena",
      name: "Abena Owusu",
      dues: THIRDS,
      onPlan: true,
      paid: 630,
      history: [card(ago(40), 630)],
    },
    {
      id: "tolu",
      name: "Tolu Bankole",
      contact: "+44 7700 900162",
      reminded: ago(2),
    },
    {
      id: "yvonne",
      name: "Yvonne Clarke",
      paid: 1890,
      history: [card(ago(12), 1890)],
    },
    {
      id: "halima",
      name: "Halima Sani",
      paid: 630,
      history: [card(ago(8), 630)],
    },
    {
      id: "joy",
      name: "Joy Mensah",
      bank: {
        amount: 630,
        sent: ago(9),
        state: "returned",
        why: "The account number didn’t match the name",
      },
    },
    {
      id: "grace",
      name: "Grace Thomas",
      paid: 1890,
      history: [card(ago(26), 1890)],
      out: {
        on: ago(1),
        said: "Mum’s operation is that week. I’m so sorry. Please take photos of everything.",
      },
    },
    {
      id: "patrice",
      name: "Patrice Joseph",
      paid: 630,
      history: [card(ago(10), 630)],
    },
  ]),
  costs: [
    {
      id: "villas",
      title: "Two villas, five nights",
      amount: 9800,
      paid: 4900,
      back: 4900,
      note: `Free to cancel until ${day(soon(14))}`,
    },
    {
      id: "costumes",
      title: "Costumes for twelve",
      amount: 8400,
      paid: 3600,
      back: 0,
      note: "The band keeps deposits",
    },
    {
      id: "jouvert",
      title: "J’ouvert for twelve",
      amount: 1320,
      paid: 0,
      back: 0,
      note: "On hold, nothing paid yet",
    },
    {
      id: "bus",
      title: "Minibus and driver",
      amount: 1480,
      paid: 740,
      back: 370,
      note: "Half back until February",
    },
  ],
};

const LAGOS: GroupTrip = {
  id: "lagos-with-the-lot",
  name: "Lagos with the lot",
  place: "Lagos",
  start: "2027-01-08",
  end: "2027-01-12",
  status: "collecting",
  currency: "NGN",
  img: apartment,
  fee: 138000,
  autoRemind: true,
  asked: [{ contact: "temi@example.com", can: ["invite", "plan"] }],
  people: people(
    331000,
    [{ on: soon(5), amount: 331000 }],
    [
      { id: "you", name: "Zainab Musa", you: true, role: "organiser" },
      { id: "dele", name: "Dele Ajayi" },
      { id: "temi", name: "Temi Cole" },
      { id: "femi", name: "Femi Obi", contact: "+44 7700 900145" },
      { id: "zuri", name: "Zuri Kamau" },
      { id: "nia", name: "Nia Brown", contact: "+1 555 0142" },
    ],
  ),
  costs: [
    {
      id: "house",
      title: "The Gold House, four nights",
      amount: 1560000,
      paid: 0,
      back: 0,
      note: "On hold, nothing paid yet",
    },
    {
      id: "table",
      title: "The Long Table for six",
      amount: 288000,
      paid: 0,
      back: 0,
      note: "On hold, nothing paid yet",
    },
  ],
};

const REUNION: GroupTrip = {
  id: "accra-class-of-2004",
  name: "Accra, class of 2004",
  place: "Accra",
  start: "2026-12-10",
  end: "2026-12-15",
  status: "finished",
  currency: "GBP",
  img: table,
  fee: 640,
  autoRemind: false,
  asked: [],
  people: people(
    1080,
    [{ on: "2026-11-20", amount: 1080 }],
    [
      {
        id: "you",
        name: "Zainab Musa",
        you: true,
        role: "organiser",
        paid: 1080,
      },
      {
        id: "kwame",
        name: "Kwame Boateng",
        role: "co",
        can: ALL_CAN,
        paid: 1080,
      },
      { id: "efua", name: "Efua Darko", paid: 1080 },
      { id: "sam", name: "Sam Okoro", paid: 1080 },
      { id: "lindiwe", name: "Lindiwe Nkosi", paid: 1080 },
      { id: "amir", name: "Amir Bello", paid: 1080 },
      { id: "chloe", name: "Chloé Diallo", paid: 1080 },
      { id: "tunde", name: "Tunde Ade", paid: 1080 },
    ],
  ),
  costs: [
    {
      id: "hotel",
      title: "Marble House, five nights",
      amount: 5200,
      paid: 5120,
      back: 0,
      note: "Four rooms",
    },
    {
      id: "dinner",
      title: "Reunion dinner",
      amount: 1440,
      paid: 1392,
      back: 0,
      note: "Eight seats",
    },
    {
      id: "coast",
      title: "Day on the coast",
      amount: 960,
      paid: 888,
      back: 0,
      note: "Driver, lunch and castle entry",
    },
    {
      id: "taxi",
      title: "Airport cars",
      amount: 400,
      paid: 360,
      back: 0,
      note: "Two there, two back",
    },
  ],
};
export const TRIPS = [OLD_GIRLS, LAGOS, REUNION];

/* ---------- The same trips in other states, opened with ?show= ---------- */
export const SHOWS = [
  "paid",
  "new",
  "cancelled",
  "returned",
  "thanked",
  "short",
  "alone",
] as const;
export type Show = (typeof SHOWS)[number];
export const isShow = (s: string | null): s is Show =>
  SHOWS.includes(s as Show);
export function inState(t: GroupTrip, show: Show): GroupTrip {
  switch (show) {
    case "paid":
      return {
        ...t,
        people: t.people
          .filter((p) => !p.out)
          .map((p) => ({ ...p, paid: p.share, bank: undefined })),
      };
    case "new":
      return {
        ...t,
        people: t.people
          .filter((p) => !p.out)
          .map((p) => ({
            ...p,
            paid: 0,
            bank: undefined,
            onPlan: false,
            history: [],
            reminded: undefined,
            dues: [
              { on: soon(10), amount: p.share / 3 },
              { on: soon(30), amount: (p.share / 3) * 2 },
            ],
          })),
      };
    case "cancelled": {
      const back = sharesBack(t, false).rows;
      return {
        ...t,
        status: "cancelled",
        cancelled: {
          on: ago(1),
          why: "Too many of us can’t get the time off. We’ll try again next year.",
        },
        people: t.people.map((p) => {
          const r = back.find((x) => x.person.id === p.id);
          return r
            ? {
                ...p,
                refund: {
                  amount: r.back,
                  on: ago(1),
                  state: p.id === "yvonne" ? "stuck" : "sent",
                },
              }
            : p;
        }),
      };
    }
    case "alone":
      return {
        ...t,
        asked: [],
        people: t.people.map((p) =>
          p.role === "co" ? { ...p, role: "member", can: undefined } : p,
        ),
      };
    case "short":
      return {
        ...t,
        costs: t.costs.map((c, i) =>
          i === 0 ? { ...c, paid: c.paid + 400 } : c,
        ),
      };
    case "returned":
      return { ...t, returned: true };
    case "thanked":
      return {
        ...t,
        returned: true,
        thanks: {
          on: ago(2),
          text: "Twenty-two years, and nobody has changed except the hair.",
        },
        reviews: { asked: ago(2), done: ["kwame", "efua", "sam"] },
      };
  }
}

/* ---------- Templates ---------- */
export const TEMPLATES: Template[] = [
  {
    id: "carnival-crew",
    name: "Carnival crew",
    note: "Villa, costumes and J’ouvert, with deposits early because bands fill up.",
    img: carnival,
    each: 1900,
    people: "8 to 20 people",
    days: [
      { day: "Friday", plans: ["Check in", "First fete"] },
      { day: "Saturday", plans: ["Beach, slowly"] },
      { day: "Sunday", plans: ["Collect costumes", "Early night"] },
      { day: "Monday", plans: ["J’ouvert, 3am", "Monday mas"] },
      { day: "Tuesday", plans: ["On the road all day"] },
      { day: "Wednesday", plans: ["Fish by the sea", "Fly home"] },
    ],
    payments: [
      "A third to say yes",
      "A third two months before",
      "The rest three weeks before",
    ],
    jobs: ["Costume sizes", "Dietary needs", "Flight times", "Who’s sharing"],
  },
  {
    id: "home-for-december",
    name: "Home for December",
    note: "Family from everywhere, one house, and room for people to come and go.",
    img: arrivals,
    each: 850,
    people: "6 to 15 people",
    days: [
      { day: "First day", plans: ["Airport cars", "Everyone eats"] },
      {
        day: "In between",
        plans: ["Beach day", "Grandma’s", "One big night out"],
      },
      { day: "Last day", plans: ["Family photo", "Airport cars"] },
    ],
    payments: ["A deposit to hold the house", "The rest a month before"],
    jobs: ["Flight times", "Who’s bringing what", "Room for the elders"],
  },
  {
    id: "school-reunion",
    name: "School reunion",
    note: "A hotel, a dinner and one day out. Everything else is catching up.",
    img: table,
    each: 1100,
    people: "10 to 40 people",
    days: [
      { day: "Friday", plans: ["Check in", "Drinks"] },
      { day: "Saturday", plans: ["Day out", "Reunion dinner"] },
      { day: "Sunday", plans: ["Late breakfast", "Goodbyes"] },
    ],
    payments: ["A deposit to say yes", "The rest six weeks before"],
    jobs: ["Old photos", "Dietary needs", "Who’s sharing"],
  },
  {
    id: "wedding-guests",
    name: "Wedding guests",
    note: "Rooms for both families, with each household paying for its own.",
    img: hotel,
    each: 700,
    people: "15 to 60 people",
    days: [
      { day: "The day before", plans: ["Check in", "Family dinner"] },
      {
        day: "The wedding",
        plans: ["Cars to the ceremony", "Cars back, late"],
      },
      { day: "The day after", plans: ["Long breakfast"] },
    ],
    payments: ["Each room in full, two months before"],
    jobs: ["Rooms by household", "Access needs", "Car seats"],
  },
];
/** Photos people can recognise their own trips by. */
export const COVERS = {
  apartment,
  arrivals,
  carnival,
  hammock,
  hotel,
  party,
  table,
};
