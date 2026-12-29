import type { Currency, Ev } from "./types";

export interface City {
  name: string;
  country: string;
  world: Ev["world"];
  currency: Currency;
  at: [number, number];
}
/** Where events can be held. TODO(backend): the admin portal's list of cities. */
export const CITIES: City[] = [
  {
    name: "Lagos",
    country: "Nigeria",
    world: "detty",
    currency: "NGN",
    at: [6.4412, 3.4179],
  },
  {
    name: "Abuja",
    country: "Nigeria",
    world: "detty",
    currency: "NGN",
    at: [9.0643, 7.4892],
  },
  {
    name: "Accra",
    country: "Ghana",
    world: "detty",
    currency: "GHS",
    at: [5.5571, -0.1818],
  },
  {
    name: "Nairobi",
    country: "Kenya",
    world: "detty",
    currency: "KES",
    at: [-1.2864, 36.8172],
  },
  {
    name: "Cape Town",
    country: "South Africa",
    world: "detty",
    currency: "ZAR",
    at: [-33.9249, 18.4241],
  },
  {
    name: "Johannesburg",
    country: "South Africa",
    world: "detty",
    currency: "ZAR",
    at: [-26.1952, 28.0341],
  },
  {
    name: "Port of Spain",
    country: "Trinidad and Tobago",
    world: "mash",
    currency: "TTD",
    at: [10.6689, -61.5075],
  },
  {
    name: "Kingston",
    country: "Jamaica",
    world: "mash",
    currency: "JMD",
    at: [18.0068, -76.7936],
  },
  {
    name: "Bridgetown",
    country: "Barbados",
    world: "mash",
    currency: "BBD",
    at: [13.0975, -59.6165],
  },
];
export const KINDS = [
  "Fete",
  "Party",
  "Concert",
  "Music festival",
  "Cultural festival",
  "Carnival",
  "Summit",
  "Conference",
  "Vendor market",
  "Food and drink",
  "Art and film",
  "Sport",
  "Religious",
  "Community",
  "Something else",
];
export const AGES: { id: Ev["age"]; title: string; note: string }[] = [
  { id: "all", title: "All ages", note: "Children can come with an adult" },
  {
    id: "16",
    title: "16 and over",
    note: "Door staff ask for ID if they’re unsure",
  },
  {
    id: "18",
    title: "18 and over",
    note: "Buyers confirm their age at checkout",
  },
  {
    id: "21",
    title: "21 and over",
    note: "Buyers confirm their age at checkout",
  },
];

/** Where the map starts for a town we don't have: the middle of the continent, or of the Caribbean. */
export const FAR: Record<"detty" | "mash", [number, number]> = {
  detty: [4, 14],
  mash: [15, -66],
};
export const noPin = (at: [number, number]) =>
  Object.values(FAR).some((f) => f[0] === at[0] && f[1] === at[1]);
