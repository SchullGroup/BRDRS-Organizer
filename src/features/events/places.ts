import type { Currency, Ev } from "./types";

export interface City {
  name: string;
  country: string;
  world: Ev["world"];
  currency: Currency;
  at: [number, number];
}
/** Where events can be held. */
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
/** The clocks at the venue, for a town we don't have. Its country also says which side of BRDRS shows it. */
export const COUNTRIES: Record<Ev["world"], Record<string, string>> = {
  detty: {
    Algeria: "Africa/Algiers",
    Angola: "Africa/Luanda",
    Benin: "Africa/Porto-Novo",
    Botswana: "Africa/Gaborone",
    "Burkina Faso": "Africa/Ouagadougou",
    Burundi: "Africa/Bujumbura",
    Cameroon: "Africa/Douala",
    "Cape Verde": "Atlantic/Cape_Verde",
    "Central African Republic": "Africa/Bangui",
    Chad: "Africa/Ndjamena",
    Comoros: "Indian/Comoro",
    Congo: "Africa/Brazzaville",
    "Democratic Republic of the Congo": "Africa/Kinshasa",
    Djibouti: "Africa/Djibouti",
    Egypt: "Africa/Cairo",
    "Equatorial Guinea": "Africa/Malabo",
    Eritrea: "Africa/Asmara",
    Eswatini: "Africa/Mbabane",
    Ethiopia: "Africa/Addis_Ababa",
    Gabon: "Africa/Libreville",
    Gambia: "Africa/Banjul",
    Ghana: "Africa/Accra",
    Guinea: "Africa/Conakry",
    "Guinea-Bissau": "Africa/Bissau",
    "Ivory Coast": "Africa/Abidjan",
    Kenya: "Africa/Nairobi",
    Lesotho: "Africa/Maseru",
    Liberia: "Africa/Monrovia",
    Libya: "Africa/Tripoli",
    Madagascar: "Indian/Antananarivo",
    Malawi: "Africa/Blantyre",
    Mali: "Africa/Bamako",
    Mauritania: "Africa/Nouakchott",
    Mauritius: "Indian/Mauritius",
    Morocco: "Africa/Casablanca",
    Mozambique: "Africa/Maputo",
    Namibia: "Africa/Windhoek",
    Niger: "Africa/Niamey",
    Nigeria: "Africa/Lagos",
    Rwanda: "Africa/Kigali",
    "São Tomé and Príncipe": "Africa/Sao_Tome",
    Senegal: "Africa/Dakar",
    Seychelles: "Indian/Mahe",
    "Sierra Leone": "Africa/Freetown",
    Somalia: "Africa/Mogadishu",
    "South Africa": "Africa/Johannesburg",
    "South Sudan": "Africa/Juba",
    Sudan: "Africa/Khartoum",
    Tanzania: "Africa/Dar_es_Salaam",
    Togo: "Africa/Lome",
    Tunisia: "Africa/Tunis",
    Uganda: "Africa/Kampala",
    Zambia: "Africa/Lusaka",
    Zimbabwe: "Africa/Harare",
  },
  mash: {
    Anguilla: "America/Anguilla",
    "Antigua and Barbuda": "America/Antigua",
    Aruba: "America/Aruba",
    Bahamas: "America/Nassau",
    Barbados: "America/Barbados",
    Belize: "America/Belize",
    Bermuda: "Atlantic/Bermuda",
    "British Virgin Islands": "America/Tortola",
    "Cayman Islands": "America/Cayman",
    Cuba: "America/Havana",
    Curaçao: "America/Curacao",
    Dominica: "America/Dominica",
    "Dominican Republic": "America/Santo_Domingo",
    Grenada: "America/Grenada",
    Guadeloupe: "America/Guadeloupe",
    Guyana: "America/Guyana",
    Haiti: "America/Port-au-Prince",
    Jamaica: "America/Jamaica",
    Martinique: "America/Martinique",
    Montserrat: "America/Montserrat",
    "Puerto Rico": "America/Puerto_Rico",
    "Saint Kitts and Nevis": "America/St_Kitts",
    "Saint Lucia": "America/St_Lucia",
    "Saint Vincent and the Grenadines": "America/St_Vincent",
    "Sint Maarten": "America/Lower_Princes",
    Suriname: "America/Paramaribo",
    "Trinidad and Tobago": "America/Port_of_Spain",
    "Turks and Caicos Islands": "America/Grand_Turk",
    "US Virgin Islands": "America/St_Thomas",
  },
};
/** Where else a company can be based. */
export const ABROAD = [
  "Canada",
  "France",
  "Germany",
  "Ireland",
  "Netherlands",
  "United Kingdom",
  "United States",
];
export const zoneOf = (country = "") =>
  COUNTRIES.detty[country] ?? COUNTRIES.mash[country];
export const worldOf = (country: string): Ev["world"] =>
  country in COUNTRIES.mash ? "mash" : "detty";
const MONEY: Record<string, Currency> = {
  Rwanda: "RWF",
  Anguilla: "XCD",
  "Antigua and Barbuda": "XCD",
  Dominica: "XCD",
  Grenada: "XCD",
  Montserrat: "XCD",
  "Saint Kitts and Nevis": "XCD",
  "Saint Lucia": "XCD",
  "Saint Vincent and the Grenadines": "XCD",
  Guadeloupe: "EUR",
  Martinique: "EUR",
};
/** What a country sells in. Dollars where we can't take its own money. */
export const moneyOf = (country: string): Currency =>
  CITIES.find((c) => c.country === country)?.currency ??
  MONEY[country] ??
  "USD";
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
