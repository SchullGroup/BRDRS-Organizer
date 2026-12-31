/** What a link or a seller brought in. Refunded tickets don't count, here or in what a seller earns. */
export interface Came {
  buyers: number;
  tickets: number;
  money: number;
  earned: number;
}

/** The event page's address with a tag on the end, to see what each post or flyer brings in. */
export interface TrackLink {
  id: string;
  name: string;
  /** Where the organiser puts it, such as Instagram. */
  where: string;
  /** What goes after `?via=`. */
  code: string;
  visits: number;
  on: boolean;
  /** Counted by the backend. The demo counts its sample orders. */
  came?: Came;
}

/** What a seller earns. The organiser sets it and pays it. */
export interface Pay {
  per: "ticket" | "share" | "none";
  /** Money for each ticket, or a percentage of its price. */
  amount: number;
}
export interface Payment {
  id: string;
  amount: number;
  on: string;
}

/** Someone who sells tickets with a link of their own. */
export interface Seller {
  id: string;
  name: string;
  kind: "promoter" | "host";
  pay: Pay;
  code: string;
  visits: number;
  state: "invited" | "selling" | "paused" | "removed" | "declined";
  /** A record of what the organiser has paid them. BRDRS doesn't move this money. */
  paid: Payment[];
  came?: Came;
  owed?: number;
}

export type AdId = "meta" | "google" | "tiktok";
export interface Marketing {
  links: TrackLink[];
  sellers: Seller[];
  ads: Record<AdId, string>;
  /** Tickets sold with no link, and free ones. */
  straight?: number;
  guestList?: number;
}
