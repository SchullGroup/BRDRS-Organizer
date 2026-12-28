export type About = "trips" | "events";
export interface Answer {
  about: About;
  q: string;
  a: string[];
  go?: { to: string; label: string };
}

/** Each answer describes something this portal does today. Rules BRDRS still has to set, such as fees and payout days, are left out on purpose. */
export const ANSWERS: Answer[] = [
  {
    about: "trips",
    q: "How do I get people onto a trip?",
    a: [
      "Open the trip and choose Invite. Share the link or the code, or add people by name and email.",
      "Anyone who asks to join waits under Members until you let them in.",
    ],
    go: { to: "/trips", label: "Open my trips" },
  },
  {
    about: "trips",
    q: "How do I see who has paid?",
    a: [
      "Open the trip, then Collect money. Everyone is listed with what they’ve paid and what’s left. Late payments, bank payments and payment plans each have their own tab.",
      "Press a name to change how they pay, or to record cash.",
    ],
  },
  {
    about: "trips",
    q: "Someone is late. Can I remind them?",
    a: [
      "Yes. In Collect money, open the Late tab and send a reminder to one person or to everyone who’s late. You can read the message before it goes.",
    ],
  },
  {
    about: "trips",
    q: "Someone has dropped out. What do I do?",
    a: [
      "Open Members, then the menu beside their name, and choose Refund or take off the trip. We show what they’ve paid and what’s already been spent, so you can agree what goes back before anything is sent.",
    ],
  },
  {
    about: "trips",
    q: "How do we split a cost?",
    a: [
      "Open Splits and add the cost. Choose who it was for and who paid. Settle up then works out the fewest payments that make everyone even.",
    ],
  },
  {
    about: "trips",
    q: "Can someone help me run the trip?",
    a: [
      "Yes. Open Settings, then Co-organisers, and ask someone on the trip. They can help with people and plans, but can’t cancel the trip or send refunds.",
    ],
  },
  {
    about: "trips",
    q: "Can I run the same trip again?",
    a: [
      "Yes. Choose Copy on a past trip, then pick what to bring over: the plan, the people to invite again, the payment dates, who shared with who, and the checklist. What people paid stays with the old trip.",
      "Templates are there if you’d rather start from one of ours.",
    ],
    go: { to: "/templates", label: "See templates" },
  },
  {
    about: "trips",
    q: "How do I cancel a trip?",
    a: [
      "Open Settings and choose Cancel trip. You’ll see what each person gets back before you confirm, and everyone is told.",
    ],
  },
  {
    about: "events",
    q: "What do I need before I can publish an event?",
    a: [
      "The dates, the venue, at least one ticket, and a few words about it. Your event’s home page lists whatever is still missing.",
    ],
    go: { to: "/events", label: "Open my events" },
  },
  {
    about: "events",
    q: "Can I keep some tickets back?",
    a: [
      "Yes. In Tickets, open Held and free. Hold tickets for press or sponsors, release them whenever you like, or send someone a free one by email.",
    ],
  },
  {
    about: "events",
    q: "What happens when tickets sell out?",
    a: [
      "If you’ve turned on the waiting list, people can leave their email. Offers go out in the order they joined.",
    ],
  },
  {
    about: "events",
    q: "How does scanning work at the door?",
    a: [
      "Open Check-in and invite your door staff. They get a link that opens the scanner on their own phone, with nothing to install and no account.",
      "The scanner keeps working without signal and sends the scans when the phone is back online. You can also look people up by name.",
    ],
  },
  {
    about: "events",
    q: "Can I practise scanning before the day?",
    a: [
      "Yes. Until the doors open, the scanner runs in practice mode. Those scans don’t count.",
    ],
  },
  {
    about: "events",
    q: "Someone wants a refund. How do I answer?",
    a: [
      "Open Orders and choose Asked for a refund. You can send the money back or say no with a reason. A refunded ticket stops working at the door.",
    ],
  },
  {
    about: "events",
    q: "I have to move the date. What happens to tickets?",
    a: [
      "On the event’s home page, choose Postpone. Tickets move to the new date by themselves, and you set how long people have to ask for a refund. Everyone with a ticket is told.",
    ],
  },
];
