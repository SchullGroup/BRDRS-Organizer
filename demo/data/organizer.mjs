/* Sample answers for the organiser portal: the same three trips, people, amounts and dates as src/features/groups/data.ts,
   so the older pages and the newer ones tell one story. Everyone here is invented.

   What you change in the portal is remembered here (invite someone, tick an item, lock a booking) until the file is saved,
   the server restarts, or an hour goes by with no changes. To see other states:
     http://localhost:4630/organizer/practice/reset    start afresh
     http://localhost:4630/organizer/practice/empty    an organiser with no trips yet, until the next reset
   Two more trips open by address without being listed: /trips/tobago-someday (a draft) and /trips/jamaica-that-wasnt (cancelled). */

const WEB = "http://localhost:4623", PHOTO = (name) => `${WEB}/src/features/groups/media/${name}.jpg`;
const YOU = "u-organizer";

/* ---------- Dates and words ---------- */
const iso = (d) => d.toLocaleDateString("en-CA");
const shift = (from, n) => { const d = new Date(`${from.slice(0, 10)}T12:00`); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date()), ago = (n) => shift(today(), -n), soon = (n) => shift(today(), n);
const past = (on) => on.slice(0, 10) < today();
const midnight = (on) => (on ? `${on.slice(0, 10)}T00:00:00.000Z` : null), endOf = (on) => (on ? `${on.slice(0, 10)}T22:59:59.000Z` : null);
/** A moment n days ago at a local time, never later than now. */
const at = (n, time = "10:00") => { const d = new Date(`${ago(n)}T${time}`); return new Date(Math.min(d.getTime(), Date.now() - 60_000)).toISOString(); };
const minsAgo = (n) => new Date(Date.now() - n * 60_000).toISOString(), now = () => new Date().toISOString();
const SIGN = { NGN: "₦", GHS: "GH₵", KES: "KSh", ZAR: "R", RWF: "FRw", TTD: "TT$", JMD: "J$", BBD: "Bds$", XCD: "EC$", USD: "$", GBP: "£", EUR: "€", CAD: "CA$" };
const money = (n, c) => SIGN[c] + n.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const short = (on) => new Date(`${on.slice(0, 10)}T12:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (list) => (list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
const first = (name) => name.split(" ")[0], cents = (n) => Math.round(n * 100) / 100, sum = (list, f) => cents(list.reduce((n, x) => n + f(x), 0));
let ids = 0;
const newId = (kind) => `${kind}-${Date.now().toString(36)}${ids++}`;
const slug = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/* ---------- What a trip starts with ---------- */
const EVERYTHING = ["invite", "plan", "money", "remind", "bookings"];
const person = (p) => ({ userId: `u-${p.id}`, email: `${p.id}@example.com`, phoneNumber: null, role: "MEMBER", rsvp: "GOING", isExempt: false, payCurrency: null, paid: 0, cash: 0, waiting: 0, share: null, dues: null, planned: false, onPlan: false, bank: null, history: [], out: null, refund: null, can: null, rsvpBy: null, addedAt: null, lastActiveAt: at(1, "19:20"), ...p });
const you = (p) => person({ id: "you", name: "Zainab Musa", userId: YOU, email: "zainab@example.com", role: "ORGANIZER", lastActiveAt: now(), ...p });
const plan = (p) => ({ time: null, category: "OTHER", status: "HELD", unitPrice: null, perPerson: false, paymentMode: "GROUP_WALLET", bookingRef: null, sourceLabel: null, offeringId: null, pollId: null, holdExpiresAt: null, refundable: 0, refundNote: null, autoLock: false, who: null, bookedElsewhere: false, bookedSpots: 0, needsSpots: 0, ...p });
const room = (p) => ({ roomType: null, capacity: 2, bookingRef: null, offeringId: null, checkIn: null, checkOut: null, who: [], ...p });
const doc = (p) => ({ fileKind: "PDF", docType: "OTHER", visibility: "ALL_MEMBERS", status: "OK", isPrivate: true, fileSize: 240_000, createdAt: at(8), ...p });
const say = (from, body, when, more) => ({ id: newId("msg"), type: "TEXT", body, deleted: false, audience: null, metadata: null, from, seenBy: 0, createdAt: when, ...more });
const card = (on, amount) => ({ on, amount, how: "Card" });
const share = (memberId, amount, settled, more) => ({ id: newId("share"), memberId, amount, settledAt: settled ? at(2) : null, confirmedManually: settled === "hand", lastNudgedAt: null, ...more });
const base = (t) => ({
  cities: [], coverImageUrl: null, status: "COLLECTING", note: null, budgetPerPerson: 0, maxGroupSize: null, rsvpDeadline: null, approvalThreshold: null, acceptedCurrencies: [t.currency], requireJoinApproval: true, coOrganizersEditMoney: false, trustedContacts: false,
  settledAt: null, walletFrozen: false, expiry: "NEVER", expiresAt: null, opens: 0, code: slug(t.name).replace(/-/g, "").slice(0, 10), members: [you()], requests: [], walletSetUp: false,
  plan: { contributionMode: "SAME", autoCharge: false, autoChargePaused: false, autoReminders: true }, schedule: [], spendLimit: null, spends: [], refunds: [], returned: 0, cancelledAt: null, cancelReason: null, reviews: null, depositAmount: null, depositRefundable: true, leftoverAction: null, splits: [], ledger: { splitDefaultMethod: "EVEN", payBackWithinHours: 168, nudgeEnabled: true, instantSettle: true },
  plans: [], polls: [], import: null, rooms: [], roomSplit: false, docSettings: { membersCanUpload: true, defaultDocVisibility: "ORGANIZERS", requiredDocTypes: [], sensitiveDocTypes: [] }, documents: [], checklist: [], chat: { muted: false, unread: 0, pinnedId: null, messages: [] },
  reminders: [], automatic: [], disputes: [], activity: [], hidden: false, ...t,
});

/* ---------- The trips ---------- */
function carnival() {
  const thirds = [{ dueDate: ago(40), amount: 630 }, { dueDate: ago(6), amount: 630 }, { dueDate: soon(18), amount: 630 }];
  const everyone = ["you", "ngozi", "kezia", "simone", "renee", "abena", "tolu", "yvonne", "halima", "joy", "grace", "patrice"];
  const paint = ["you", "ngozi", "kezia", "simone", "renee", "abena", "yvonne", "halima", "joy", "patrice"];
  const messages = [
    say("you", "Right ladies. Villas are booked, costumes are paid for in part, and I have a spreadsheet nobody asked for.", at(12, "18:04"), { seenBy: 11 }),
    say("kezia", "A spreadsheet?! We’re going to Carnival, not an audit.", at(12, "18:09"), { seenBy: 11 }),
    say("ngozi", "Let her cook. Last time we had no spreadsheet we had no beds either.", at(12, "18:11"), { seenBy: 11 }),
    say(null, "Ngozi locked the minibus and driver", at(10, "09:30"), { type: "SYSTEM" }),
    say("you", "Costume sizes to me by Friday please. The band won’t chase us, they’ll just guess.", at(6, "08:15"), { type: "ANNOUNCEMENT", audience: "EVERYONE", seenBy: 10 }),
    say("yvonne", "Sent mine. I rounded down and I will be suffering.", at(6, "08:40"), { seenBy: 9 }),
    say("kezia", null, at(5, "13:20"), { type: "SPLIT", metadata: { splitId: "paint" }, seenBy: 9 }),
    say("simone", "My bank says three to four days for the transfer, so don’t put me on the wall of shame yet.", at(3, "20:02"), { seenBy: 8 }),
    say("you", "Villa address, for anyone filling in landing cards.", at(2, "11:30"), { type: "LOCATION", metadata: { name: "The two villas", latitude: 10.6918, longitude: -61.5089 }, seenBy: 8 }),
    say("ngozi", null, at(2, "11:42"), { type: "FILE", metadata: { name: "Villa house rules.pdf", size: 318_000, isPrivate: true, url: `${WEB}/og-image.png` }, seenBy: 7 }),
    say("grace", "I can’t come. Mum’s operation is that week. I’m so sorry. Please take photos of everything.", at(1, "21:14"), { seenBy: 7 }),
    say("you", "Don’t you dare be sorry. Look after her. I’ll sort your money out tomorrow.", at(1, "21:20"), { seenBy: 7 }),
    say("renee", "Sending love Grace. We’ll FaceTime you from the road.", at(1, "21:31"), { seenBy: 6 }),
    say("joy", "My transfer bounced, by the way. Wrong name on the account. Doing it again tonight.", minsAgo(50), { seenBy: 3 }),
  ];
  return base({
    id: "carnival-old-girls", name: "Carnival with the Old Girls", destination: "Port of Spain", cities: ["Port of Spain", "Maracas"], startDate: "2027-02-05", endDate: "2027-02-10", currency: "USD", coverImageUrl: PHOTO("carnival"), code: "oldgirls27", opens: 31, depositAmount: 630, depositRefundable: false,
    note: "Two villas, one minibus and a costume each. Say yes, pay the first part and send your size.", budgetPerPerson: 1890, maxGroupSize: 14, rsvpDeadline: soon(4), approvalThreshold: 400, acceptedCurrencies: ["USD", "GBP"], expiry: "RSVP_DEADLINE", walletSetUp: true, spendLimit: 300,
    schedule: [{ id: "deposit", name: "First part", amount: 630, dueDate: ago(6) }, { id: "rest", name: "The rest", amount: 1260, dueDate: soon(18) }],
    members: [
      you({ paid: 1890, history: [card(ago(33), 1890)] }),
      person({ id: "ngozi", name: "Ngozi Eze", role: "CO_ORGANIZER", can: ["invite", "plan", "remind"], paid: 1890, history: [card(ago(30), 1890)], lastActiveAt: minsAgo(35) }),
      person({ id: "kezia", name: "Kezia Alleyne", paid: 1890, history: [card(ago(21), 630), card(ago(9), 1260)], lastActiveAt: minsAgo(140) }),
      person({ id: "simone", name: "Simone Pierre", waiting: 1890, bank: { amount: 1890, sent: ago(3), state: "WAITING", why: null }, lastActiveAt: at(1, "08:10") }),
      person({ id: "renee", name: "Renée Baptiste", paid: 1260, dues: thirds, onPlan: true, history: [card(ago(41), 630), card(ago(7), 630)], lastActiveAt: at(1, "21:31") }),
      person({ id: "abena", name: "Abena Owusu", paid: 630, dues: thirds, onPlan: true, history: [card(ago(40), 630)], payCurrency: "GBP", lastActiveAt: at(4) }),
      person({ id: "tolu", name: "Tolu Bankole", userId: null, email: null, phoneNumber: "+44 7700 900162", role: "INVITEE", rsvp: "PENDING", lastActiveAt: null }),
      person({ id: "yvonne", name: "Yvonne Clarke", paid: 1890, history: [card(ago(12), 1890)], lastActiveAt: at(1, "12:00") }),
      person({ id: "halima", name: "Halima Sani", paid: 630, history: [card(ago(8), 630)], lastActiveAt: at(2) }),
      person({ id: "joy", name: "Joy Mensah", bank: { amount: 630, sent: ago(9), state: "RETURNED", why: "The account number didn’t match the name" }, lastActiveAt: minsAgo(50) }),
      person({ id: "grace", name: "Grace Thomas", paid: 1890, history: [card(ago(26), 1890)], rsvp: "DECLINED", out: { on: ago(1), said: "Mum’s operation is that week. I’m so sorry. Please take photos of everything." }, lastActiveAt: at(1, "21:14") }),
      person({ id: "patrice", name: "Patrice Joseph", paid: 630, history: [card(ago(10), 630)], lastActiveAt: at(3) }),
    ],
    requests: [{ id: "req-camille", name: "Camille Roberts", message: "Ngozi’s cousin! I’m in Port of Spain that week anyway.", createdAt: at(1, "16:45") }],
    spends: [{ planId: "villas", amount: 4900, title: "Two villas, half now", booking: true, receipt: true }, { planId: "costumes", amount: 3600, title: "Costume deposits", booking: true, receipt: true }, { planId: "bus", amount: 740, title: "Minibus, half now", booking: true, receipt: false }],
    splits: [
      { id: "paint", title: "Paint and powder for J’ouvert", totalAmount: 120, method: "EVEN", paidBy: "kezia", createdAt: at(5, "13:20"), spentOn: ago(5), receipt: true, shares: paint.map((id) => share(id, 12, id === "kezia" || ["ngozi", "yvonne"].includes(id) ? true : id === "renee" ? "hand" : false, id === "patrice" ? { lastNudgedAt: at(1, "09:00") } : {})) },
      { id: "speaker", title: "Speaker for the villa", totalAmount: 90, method: "CUSTOM", paidBy: "you", createdAt: at(9, "17:00"), spentOn: ago(9), receipt: false, shares: [share("you", 30, true), share("ngozi", 30, true), share("yvonne", 30, false)] },
      { id: "fitting", title: "Taxis to the costume fitting", totalAmount: 48, method: "EVEN", paidBy: "ngozi", createdAt: at(14, "15:00"), spentOn: ago(14), receipt: true, shares: [share("ngozi", 16, true), share("kezia", 16, true), share("halima", 16, "hand")] },
    ],
    plans: [
      plan({ id: "bus", day: 1, time: "14:00", title: "Minibus and driver, all five days", category: "TRANSPORT", status: "LOCKED", unitPrice: 1480, refundable: 370, refundNote: "Half back until February", who: everyone, bookingRef: "BUS-2291", sourceLabel: "BRDRS", bookedSpots: 12 }),
      plan({ id: "villas", day: 1, time: "15:30", title: "Two villas, five nights", category: "STAY", status: "LOCKED", unitPrice: 9800, refundable: 4900, refundNote: `Free to cancel until ${short(soon(14))}`, who: everyone, bookingRef: "VIL-7710", offeringId: "of-villas", sourceLabel: "BRDRS", bookedSpots: 12 }),
      plan({ id: "friday", day: 1, time: "21:00", title: "Where to on Friday night?", category: "NIGHTLIFE", status: "IN_POLL", perPerson: true, paymentMode: "EACH_PERSON", pollId: "fete" }),
      plan({ id: "beach", day: 2, time: "11:00", title: "Beach, slowly", category: "EXPERIENCE", status: "LOCKED", bookedElsewhere: true, unitPrice: 0, perPerson: true }),
      plan({ id: "costumes", day: 3, time: "11:00", title: "Collect costumes for twelve", category: "SHOPPING", status: "LOCKED", unitPrice: 8400, refundNote: "The band keeps deposits", who: everyone, bookingRef: "MAS-0418", sourceLabel: "BRDRS", bookedSpots: 12 }),
      plan({ id: "jouvert", day: 4, time: "03:00", title: "J’ouvert for twelve", category: "NIGHTLIFE", status: "HELD", unitPrice: 1320, who: everyone, offeringId: "of-jouvert", sourceLabel: "BRDRS", holdExpiresAt: `${soon(3)}T18:00:00.000Z` }),
      plan({ id: "road", day: 5, time: "08:00", title: "On the road all day", category: "EXPERIENCE", status: "LOCKED", bookedElsewhere: true, unitPrice: 0, perPerson: true }),
      plan({ id: "fish", day: 6, time: "12:30", title: "Fish by the sea", category: "FOOD", status: "NEEDS_APPROVAL", unitPrice: 45, perPerson: true, paymentMode: "EACH_PERSON" }),
    ],
    polls: [
      { id: "fete", title: "Where to on Friday night?", type: "PLACES", day: 1, status: "OPEN", closesAt: endOf(soon(5)), expired: false, autoAddWinner: true, createdBy: "Ngozi Eze", closedAt: null, voted: 8, winningOptionId: null, options: [{ id: "roof", label: "Rooftop fete in Woodbrook", priceFrom: 60, votes: 4 }, { id: "avenue", label: "Soca on the Avenue", priceFrom: 35, votes: 3 }, { id: "sleep", label: "Early night, big Saturday", priceFrom: null, votes: 1 }] },
      { id: "colour", title: "Which costume section?", type: "OTHER", day: 3, status: "CLOSED", closesAt: endOf(ago(28)), expired: false, autoAddWinner: false, createdBy: "Zainab Musa", closedAt: at(28, "20:00"), voted: 12, winningOptionId: "flame", options: [{ id: "flame", label: "Flame", priceFrom: 700, votes: 9 }, { id: "tide", label: "Tide", priceFrom: 700, votes: 3 }] },
    ],
    rooms: [
      room({ id: "sea-1", name: "Sea room one", roomType: "Double, first villa", pricePerNight: 360, who: ["you", "ngozi"] }),
      room({ id: "sea-2", name: "Sea room two", roomType: "Twin, first villa", pricePerNight: 360, who: ["kezia", "yvonne"] }),
      room({ id: "garden-1", name: "Garden room one", roomType: "Twin, first villa", pricePerNight: 320, who: ["renee", "simone"] }),
      room({ id: "garden-2", name: "Garden room two", roomType: "Twin, second villa", pricePerNight: 320, who: ["abena"] }),
      room({ id: "loft-1", name: "Loft one", roomType: "Twin, second villa", pricePerNight: 300, who: ["halima", "patrice"] }),
      room({ id: "loft-2", name: "Loft two", roomType: "Twin, second villa", pricePerNight: 300, who: [] }),
    ],
    docSettings: { membersCanUpload: true, defaultDocVisibility: "ORGANIZERS", requiredDocTypes: ["PASSPORT", "FLIGHT_DETAILS"], sensitiveDocTypes: [] },
    documents: [
      doc({ id: "d-villa", title: "Villa booking", docType: "BOOKING", owner: "you", by: "you", createdAt: at(20) }),
      doc({ id: "d-rules", title: "Villa house rules", docType: "OTHER", owner: "ngozi", by: "ngozi", fileSize: 318_000, createdAt: at(2, "11:42") }),
      doc({ id: "d-pass-z", title: "Zainab passport", fileKind: "IMG", docType: "PASSPORT", visibility: "ORGANIZERS", owner: "you", by: "you", fileSize: 1_240_000, createdAt: at(18) }),
      doc({ id: "d-pass-n", title: "Ngozi passport", fileKind: "IMG", docType: "PASSPORT", visibility: "ORGANIZERS", owner: "ngozi", by: "ngozi", fileSize: 980_000, createdAt: at(17) }),
      doc({ id: "d-pass-k", title: "Kezia passport", fileKind: "IMG", docType: "PASSPORT", visibility: "ORGANIZERS", owner: "kezia", by: "kezia", fileSize: 1_100_000, createdAt: at(11) }),
      doc({ id: "d-pass-y", title: "Yvonne passport", docType: "PASSPORT", visibility: "ORGANIZERS", owner: "yvonne", by: "you", fileSize: 660_000, createdAt: at(7) }),
      doc({ id: "d-fly-n", title: "Ngozi and Zainab, flights", docType: "FLIGHT_DETAILS", owner: "you", by: "ngozi", createdAt: at(9) }),
      doc({ id: "d-fly-k", title: "Kezia flights", docType: "FLIGHT_DETAILS", owner: "kezia", by: "kezia", createdAt: at(8) }),
      doc({ id: "d-party", title: "Free drinks wristbands", fileKind: "IMG", owner: "patrice", by: "patrice", status: "REPORTED", report: { reason: "This looks like an advert, not one of ours", reportedBy: "Yvonne Clarke" }, createdAt: at(1, "14:00") }),
    ],
    checklist: [
      { id: "c-sizes", title: "Send costume sizes to the band", who: "you", isDone: true },
      { id: "c-villa", title: "Pay the rest of the villas", who: "you", isDone: false },
      { id: "c-diet", title: "Ask about dietary needs", who: "ngozi", isDone: true },
      { id: "c-driver", title: "Send flight times to the driver", who: "kezia", isDone: false },
      { id: "c-shoes", title: "Shoes you don’t mind losing", everyone: ["you", "kezia", "yvonne", "renee"] },
      { id: "c-sun", title: "Sunscreen", everyone: ["ngozi", "yvonne"] },
      { id: "c-kit", title: "First aid kit", who: null, isDone: false },
    ],
    chat: { muted: false, unread: 1, pinnedId: messages[4].id, messages },
    reminders: [
      { id: "r-tolu", kind: "PAYMENT", message: "Hi {first name}, you still owe {amount owed}. It was due {due date}. Can you pay it this week?", channels: ["SMS"], who: ["tolu"], docTypes: [], repeatEveryDays: null, stopAt: null, stoppedAt: null, lastSentAt: at(2, "09:10"), createdAt: at(2, "09:10") },
      { id: "r-docs", kind: "DOCUMENTS", message: "Hi {first name}, please upload your {documents} by {date} so we can finish check-in details.", channels: ["PUSH", "EMAIL"], who: ["simone", "renee", "abena", "halima", "joy", "patrice"], docTypes: ["PASSPORT"], repeatEveryDays: 3, stopAt: endOf(soon(12)), stoppedAt: null, lastSentAt: at(3, "10:00"), createdAt: at(9, "10:00") },
      { id: "r-rsvp", kind: "RSVP", message: "Hi {first name}, are you in for Carnival? Please answer by {deadline}.", channels: ["SMS", "EMAIL"], who: ["tolu", "halima"], docTypes: [], repeatEveryDays: 5, stopAt: endOf(soon(4)), stoppedAt: null, lastSentAt: at(5, "10:00"), createdAt: at(10, "10:00") },
    ],
    automatic: [
      ...["abena", "tolu", "joy"].map((id) => ({ who: id, installment: "First part", slot: "OVERDUE_2", sentAt: minsAgo(200) })),
      ...["abena", "tolu", "joy"].map((id) => ({ who: id, installment: "First part", slot: "OVERDUE_1", sentAt: at(3, "09:00") })),
      ...["abena", "tolu", "joy", "simone"].map((id) => ({ who: id, installment: "First part", slot: "DUE", sentAt: at(6, "09:00") })),
      ...["abena", "tolu", "joy", "simone", "halima"].map((id) => ({ who: id, installment: "First part", slot: "BEFORE", sentAt: at(9, "09:00") })),
    ],
    disputes: [{ id: "dis-patrice", title: "I didn’t have any paint", description: "I’m bringing my own old clothes and skipping the paint, so I don’t think I should pay for it.", amount: 12, status: "OPEN", resolution: null, raisedBy: "Patrice Joseph", createdAt: at(1, "10:40"), resolvedAt: null }],
    activity: [
      { at: at(1, "21:14"), type: "RSVP", text: "Grace can’t come any more" }, { at: at(1, "16:45"), type: "JOIN_REQUEST", text: "Camille asked to join" }, { at: at(1, "10:40"), type: "DISPUTE", text: "Patrice raised a problem with a split" },
      { at: at(2, "09:10"), type: "REMINDER", text: "You reminded Tolu to pay" }, { at: at(5, "13:20"), type: "SPLIT", text: "Kezia split $120 for paint and powder" }, { at: at(7, "18:00"), type: "PAYMENT", text: "Renée paid $630" }, { at: at(8, "12:00"), type: "PAYMENT", text: "Halima paid $630" }, { at: at(9, "11:00"), type: "PAYMENT", text: "Kezia paid $1,260" },
    ],
  });
}
function lagos() {
  const all = ["you", "dele", "temi", "femi", "zuri", "nia"];
  const messages = [say("you", "Two days booked, two days free. That’s the whole plan.", at(4, "18:00"), { seenBy: 5 }), say("dele", "The free days are how we end up in Epe at 4am.", at(4, "18:06"), { seenBy: 5 }), say("zuri", "And whose fault was that.", at(4, "18:07"), { seenBy: 4 })];
  return base({
    id: "lagos-with-the-lot", name: "Lagos with the lot", destination: "Lagos", startDate: "2027-01-08", endDate: "2027-01-12", currency: "NGN", coverImageUrl: PHOTO("apartment"), code: "thelot2027", opens: 9, note: "One house, one big dinner, and the rest we make up as we go.",
    budgetPerPerson: 331000, maxGroupSize: 8, rsvpDeadline: soon(3), approvalThreshold: 500000, acceptedCurrencies: ["NGN", "GBP", "USD"], requireJoinApproval: false, walletSetUp: true, schedule: [{ id: "all", name: "Your share", amount: 331000, dueDate: soon(5) }],
    members: [you(), person({ id: "dele", name: "Dele Ajayi", lastActiveAt: minsAgo(80) }), person({ id: "temi", name: "Temi Cole", role: "CO_ORGANIZER", can: ["invite", "plan"], rsvp: "PENDING", lastActiveAt: null }), person({ id: "femi", name: "Femi Obi", userId: null, email: null, phoneNumber: "+44 7700 900145", role: "INVITEE", rsvp: "PENDING", lastActiveAt: null }), person({ id: "zuri", name: "Zuri Kamau", lastActiveAt: at(1) }), person({ id: "nia", name: "Nia Brown", email: null, phoneNumber: "+1 555 0142", rsvp: "MAYBE", payCurrency: "USD", lastActiveAt: at(2) })],
    plans: [
      plan({ id: "house", day: 1, time: "15:00", title: "The Gold House, four nights", category: "STAY", unitPrice: 1560000, who: all, offeringId: "of-gold-house", sourceLabel: "The Gold House", holdExpiresAt: `${soon(2)}T17:00:00.000Z` }),
      plan({ id: "table", day: 2, time: "20:00", title: "The Long Table for six", category: "FOOD", unitPrice: 288000, who: all, offeringId: "of-long-table", sourceLabel: "The Long Table", holdExpiresAt: `${soon(2)}T17:00:00.000Z` }),
    ],
    rooms: [room({ id: "gold-1", name: "Upstairs front", roomType: "King", pricePerNight: 130000, offeringId: "of-gold-house", who: ["you", "zuri"] }), room({ id: "gold-2", name: "Upstairs back", roomType: "Twin", pricePerNight: 130000, offeringId: "of-gold-house", who: ["dele"] }), room({ id: "gold-3", name: "Garden room", roomType: "Twin", pricePerNight: 130000, offeringId: "of-gold-house" })],
    checklist: [{ id: "c-cars", title: "Book the airport cars", who: "you", isDone: false }, { id: "c-shoes", title: "Something smart for dinner", everyone: ["zuri"] }], chat: { muted: false, unread: 0, pinnedId: null, messages },
    activity: [{ at: at(3, "11:00"), type: "MEMBER_ADDED", text: "Zuri is going" }, { at: at(4, "17:40"), type: "ITINERARY", text: "You put The Gold House on hold" }, { at: at(5, "09:00"), type: "MEMBER_ADDED", text: "You invited 5 people" }],
  });
}
function accra() {
  const list = [["kwame", "Kwame Boateng"], ["efua", "Efua Darko"], ["sam", "Sam Okoro"], ["lindiwe", "Lindiwe Nkosi"], ["amir", "Amir Bello"], ["chloe", "Chloé Diallo"], ["tunde", "Tunde Ade"]], all = ["you", ...list.map(([id]) => id)], when = (on, time) => new Date(`${on}T${time}`).toISOString();
  const photo = say("efua", "Home. Voice gone. Best five days of the year.", when("2026-12-16", "08:20"), { seenBy: 7 });
  return base({
    id: "accra-class-of-2004", name: "Accra, class of 2004", destination: "Accra", cities: ["Accra", "Cape Coast"], startDate: "2026-12-10", endDate: "2026-12-15", status: "LOCKED", currency: "GBP", coverImageUrl: PHOTO("table"), code: "classof04", opens: 22, note: "Twenty-two years. Nobody is allowed to say they’re too busy.", budgetPerPerson: 1080, rsvpDeadline: "2026-11-10", walletSetUp: true,
    schedule: [{ id: "all", name: "Your share", amount: 1080, dueDate: "2026-11-20" }], members: [you({ paid: 1080, history: [card("2026-11-02", 1080)] }), ...list.map(([id, name]) => person({ id, name, paid: 1080, role: id === "kwame" ? "CO_ORGANIZER" : "MEMBER", can: id === "kwame" ? EVERYTHING : null, history: [card("2026-11-19", 1080)], lastActiveAt: at(9) }))],
    spends: [{ planId: "hotel", amount: 5120, title: "Marble House, five nights", booking: true, receipt: true }, { planId: "dinner", amount: 1392, title: "Reunion dinner", booking: true, receipt: true }, { planId: "coast", amount: 888, title: "Day on the coast", booking: true, receipt: true }, { planId: "cars", amount: 360, title: "Airport cars", booking: true, receipt: false }, { amount: 640, title: "BRDRS service fee", booking: false, receipt: false, fee: true }],
    splits: [
      { id: "boat", title: "Boat back from the beach", totalAmount: 64, method: "EVEN", paidBy: "kwame", createdAt: when("2026-12-13", "18:30"), spentOn: "2026-12-13", receipt: true, shares: all.map((id) => share(id, 8, !["amir", "chloe"].includes(id))) },
      { id: "photo", title: "Photographer’s extra hour", totalAmount: 120, method: "EVEN", paidBy: "you", createdAt: when("2026-12-12", "23:10"), spentOn: "2026-12-12", receipt: true, shares: all.map((id) => share(id, 15, id === "sam" ? "hand" : true)) },
    ],
    plans: [
      plan({ id: "cars", day: 1, time: "13:00", title: "Airport cars, two there and two back", category: "TRANSPORT", status: "LOCKED", unitPrice: 360, who: all, bookingRef: "CAR-5520", sourceLabel: "BRDRS", bookedSpots: 8 }), plan({ id: "hotel", day: 1, time: "15:00", title: "Marble House, five nights", category: "STAY", status: "LOCKED", unitPrice: 5120, who: all, bookingRef: "MAR-1180", offeringId: "of-marble", sourceLabel: "Marble House", bookedSpots: 8 }),
      plan({ id: "dinner", day: 3, time: "19:30", title: "Reunion dinner", category: "FOOD", status: "LOCKED", unitPrice: 1392, who: all, bookingRef: "DIN-0820", sourceLabel: "BRDRS", bookedSpots: 8 }), plan({ id: "coast", day: 4, time: "08:00", title: "Day on the coast", category: "EXPERIENCE", status: "LOCKED", unitPrice: 888, who: all, bookingRef: "CST-3307", sourceLabel: "BRDRS", bookedSpots: 8 }),
    ],
    rooms: [["you", "efua"], ["kwame", "tunde"], ["lindiwe", "chloe"], ["sam", "amir"]].map((who, i) => room({ id: `marble-${i + 1}`, name: `Room ${204 + i}`, roomType: "Twin", pricePerNight: 256, bookingRef: "MAR-1180", offeringId: "of-marble", who })),
    documents: [doc({ id: "d-hotel", title: "Marble House invoice", docType: "BOOKING", owner: "you", by: "you", createdAt: when("2026-12-15", "11:00") })], checklist: [{ id: "c-photos", title: "Bring one old photo", everyone: all }, { id: "c-song", title: "Print the school song", who: "kwame", isDone: true }],
    chat: { muted: false, unread: 0, pinnedId: null, messages: [say("kwame", "Who has the group photo from the castle?", when("2026-12-15", "21:00"), { seenBy: 7 }), photo] },
    activity: [{ at: when("2026-12-15", "11:00"), type: "DOCUMENT", text: "You added the hotel invoice" }, { at: when("2026-12-13", "18:30"), type: "SPLIT", text: "Kwame split £64 for the boat" }, { at: when("2026-12-12", "23:10"), type: "SPLIT", text: "You split £120 for the photographer" }],
  });
}
const draft = () => base({ id: "tobago-someday", name: "Tobago, someday soon", destination: "Tobago", startDate: "2027-05-14", endDate: "2027-05-18", status: "DRAFT", currency: "NGN", budgetPerPerson: 0, hidden: true, note: "" });
const cancelled = () => base({ id: "jamaica-that-wasnt", name: "Jamaica, the one that wasn’t", destination: "Montego Bay", startDate: "2027-03-19", endDate: "2027-03-23", status: "CANCELLED", currency: "USD", coverImageUrl: PHOTO("hammock"), budgetPerPerson: 900, hidden: true, members: [you(), person({ id: "dele", name: "Dele Ajayi", rsvp: "MAYBE" }), person({ id: "zuri", name: "Zuri Kamau" })], activity: [{ at: at(12), type: "CANCELLED", text: "You cancelled the trip" }] });

/* ---------- Sums, worked out from the lists above so every page agrees ---------- */
const find = (t, id) => t.members.find((m) => m.id === id), nameOf = (t, id) => find(t, id)?.name ?? null;
const nights = (t, r) => Math.max(1, Math.round((new Date(midnight(r?.checkOut ?? t.endDate)) - new Date(midnight(r?.checkIn ?? t.startDate))) / 864e5));
const roomShare = (t, m) => { const r = t.roomSplit && !m.isExempt && t.rooms.find((x) => x.who.includes(m.id)); return r ? cents((r.pricePerNight * nights(t, r)) / r.who.length) : 0; };
const shareOf = (t, m) => (m.isExempt ? 0 : (m.share ?? t.budgetPerPerson) + roomShare(t, m));
const payers = (t) => t.members.filter((m) => m.rsvp !== "DECLINED" && !m.isExempt), going = (t) => t.members.filter((m) => m.rsvp === "GOING"), voters = (t) => t.members.filter((m) => ["GOING", "MAYBE"].includes(m.rsvp));
/** When one person pays. Whoever was added after a payment's day pays it with the next one, or when the trip starts if none is left. Our assumption, for BRDRS to confirm. The portal works it out the same way. */
function datesFor(t, m) {
  if (!m.addedAt || !t.schedule.some((d) => d.dueDate.slice(0, 10) <= m.addedAt)) return t.schedule;
  const ahead = t.schedule.filter((d) => d.dueDate.slice(0, 10) > m.addedAt).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), missed = sum(t.schedule.filter((d) => !ahead.includes(d)), (d) => d.amount);
  return ahead.length ? ahead.map((d, i) => (i ? d : { ...d, amount: cents(d.amount + missed) })) : [{ dueDate: t.startDate ?? m.addedAt, amount: missed }];
}
/** Payments that what they've sent so far doesn't cover, oldest first. */
function toCome(t, m) {
  let left = m.paid + m.waiting;
  const scale = t.budgetPerPerson && !m.planned ? shareOf(t, m) / t.budgetPerPerson : 1;
  return (m.dues ?? datesFor(t, m)).map((d) => ({ on: d.dueDate, amount: d.amount * scale })).sort((a, b) => a.on.localeCompare(b.on)).flatMap((d) => { const short = cents(Math.max(0, d.amount - left)); left = Math.max(0, left - d.amount); return short > 0 ? [{ on: d.on, amount: short }] : []; });
}
const lateBy = (t, m) => sum(toCome(t, m).filter((d) => past(d.on)), (d) => d.amount), late = (t) => payers(t).filter((m) => lateBy(t, m) > 0);
const collected = (t) => sum(payers(t), (m) => m.paid), target = (t) => sum(payers(t), (m) => shareOf(t, m));
/** Cash handed to the organiser counts towards a share, but isn't in the wallet until it's added. Money places gave back is. */
const cash = (t) => sum(t.members, (m) => m.cash), wallet = (t) => { const paid = cents(sum(t.members, (m) => m.paid) - cash(t)), spent = cents(sum(t.spends, (s) => s.amount) + sum(t.splits.filter((s) => s.paidBy === "WALLET"), (s) => s.totalAmount) - t.returned); return { paid, spent, available: cents(paid - spent - sum(t.refunds, (r) => r.amount)) }; };
const over = (t) => !!t.endDate && past(t.endDate), who = (t, p) => (p.who ?? going(t).map((m) => m.id)).filter((id) => find(t, id)), costOf = (t, p) => cents((p.unitPrice ?? 0) * (p.perPerson ? who(t, p).length : 1));
const log = (t, type, text) => t.activity.unshift({ at: now(), type, text });

/* ---------- The shapes the portal expects ---------- */
const basics = (t) => ({ id: t.id, name: t.name, destination: t.destination, startDate: midnight(t.startDate), endDate: midnight(t.endDate), coverImageUrl: t.coverImageUrl, status: t.status, currency: t.currency });
const listed = (t) => ({ ...basics(t), memberCount: t.members.length, going: going(t).length, wallet: { collected: collected(t), target: target(t) } });
const showTrip = (t) => ({
  ...basics(t), cities: t.cities, note: t.note, budgetPerPerson: t.budgetPerPerson || null, depositAmount: t.depositAmount, depositRefundable: t.depositRefundable, depositDueDate: t.depositDueDate ?? null, maxGroupSize: t.maxGroupSize, rsvpDeadline: endOf(t.rsvpDeadline), approvalThreshold: t.approvalThreshold, acceptedCurrencies: t.acceptedCurrencies, requireJoinApproval: t.requireJoinApproval, coOrganizersEditMoney: t.coOrganizersEditMoney, trustedContacts: t.trustedContacts,
  settledAt: t.settledAt, walletFrozen: t.walletFrozen, myRole: find(t, "you").role, inviteLinkExpiry: t.expiry, inviteLinkExpiresAt: t.expiresAt,
  stats: { collected: collected(t), target: target(t), collectedPercent: target(t) ? Math.round((collected(t) / target(t)) * 100) : 0, fullyPaid: payers(t).filter((m) => shareOf(t, m) > 0 && m.paid >= shareOf(t, m)).length, overdueAmount: sum(late(t), (m) => lateBy(t, m)), overdueMembers: late(t).length },
});
const link = (t) => ({ code: t.code, opens: t.opens, expiry: t.expiry, expiresAt: t.expiresAt });
const showMembers = (t) => ({ members: t.members.map((m) => ({ id: m.id, userId: m.userId, name: m.name, email: m.email, phoneNumber: m.phoneNumber, role: m.role, rsvp: m.rsvp, isExempt: m.isExempt, payCurrency: m.payCurrency, paid: m.paid, share: shareOf(t, m), roomShare: roomShare(t, m), rsvpBy: endOf(m.rsvpBy), addedAt: m.addedAt, lastActiveAt: m.lastActiveAt })), inviteLink: { code: t.code, opens: t.opens } });
const showWallet = (t) => { const w = wallet(t); return { setUp: t.walletSetUp, collected: w.paid, spent: w.spent, heldInCash: cash(t), spentBookings: t.spends.filter((s) => s.booking).length, available: w.available, plan: { ...t.plan, installments: t.schedule.map((s) => ({ ...s, dueDate: midnight(s.dueDate) })) }, spendingRules: { coOrganizerSpendLimit: t.spendLimit } }; };
function showLedger(t) {
  const open = t.splits.filter((s) => s.paidBy && s.paidBy !== "WALLET").flatMap((s) => s.shares.filter((x) => !x.settledAt && x.memberId !== s.paidBy).map((x) => ({ from: x.memberId, to: s.paidBy, amount: x.amount })));
  return { settings: t.ledger, balances: t.members.map((m) => {
    const splitOwed = sum(open.filter((o) => o.from === m.id), (o) => o.amount), owedToThem = sum(open.filter((o) => o.to === m.id), (o) => o.amount), owed = shareOf(t, m), next = m.rsvp === "DECLINED" ? null : toCome(t, m)[0], left = cents(owed - m.paid);
    return { memberId: m.id, paidIn: m.paid, share: owed, splitOwed, owedToThem, balance: cents(m.paid - owed - splitOwed + owedToThem), lastNudgedAt: m.nudgedAt ?? null,
      nextDue: next ? { status: past(next.on) ? "OVERDUE" : "DUE", amount: next.amount, date: midnight(next.on) } : left > 0 && m.rsvp !== "DECLINED" ? { status: "DUE", amount: left, date: midnight(t.schedule.at(-1)?.dueDate ?? t.startDate) } : { status: "PAID_UP" } };
  }) };
}
const showSplits = (t) => [...t.splits].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((s) => ({ ...s, spentOn: midnight(s.spentOn), paidBy: s.paidBy === "WALLET" ? "WALLET" : find(t, s.paidBy) ? { id: s.paidBy } : null, receipt: s.receipt ? { url: `${WEB}/og-image.png`, isPrivate: true } : null }));
/** Splits an amount by weight to the penny, so the parts always add up to it. */
const shareOut = (list, amount, all) => { let given = 0; return list.map(({ weight, ...x }, i) => { const part = i === list.length - 1 ? cents(amount - given) : Math.floor(((weight * amount) / all) * 100) / 100; given = cents(given + part); return { ...x, amount: part }; }); };
/** What each booking made from the wallet cost, what's been paid, and what comes back if the trip is called off. */
const showBookings = (t) => [
  ...t.plans.filter((p) => ["HELD", "LOCKED", "NEEDS_APPROVAL"].includes(p.status) && p.paymentMode === "GROUP_WALLET" && costOf(t, p) > 0).map((p) => { const paid = sum(t.spends.filter((s) => s.planId === p.id), (s) => s.amount); return { id: p.id, title: p.title, amount: costOf(t, p), paid, returnable: Math.min(p.refundable, paid), note: p.refundNote ?? (paid ? "Check what they give back" : p.status === "LOCKED" ? "Paid for outside the group wallet" : "On hold, nothing paid yet") }; }),
  ...t.spends.filter((s) => !s.fee && !t.plans.some((p) => p.id === s.planId)).map((s, i) => ({ id: `spend-${i}`, title: s.title, amount: s.amount, paid: s.amount, returnable: 0, note: "Paid from the group wallet" })),
  ...t.splits.filter((s) => s.paidBy === "WALLET").map((s) => ({ id: s.id, title: s.title, amount: s.totalAmount, paid: s.totalAmount, returnable: 0, note: "Paid from the group wallet" })),
];
const showPayments = (t) => ({
  people: t.members.map((m) => ({ memberId: m.id, dues: (m.dues ?? []).map((d) => ({ dueDate: midnight(d.dueDate), amount: d.amount })), inParts: m.onPlan, bank: m.bank && { amount: m.bank.amount, sentAt: midnight(m.bank.sent), state: m.bank.state, reason: m.bank.why }, history: m.history.map((h) => ({ paidAt: midnight(h.on), amount: h.amount, method: h.how })), droppedOut: m.rsvp === "DECLINED" ? { at: midnight(m.out?.on ?? m.lastActiveAt ?? today()), note: m.out?.said ?? null } : null, refund: m.refund && { amount: m.refund.amount, at: midnight(m.refund.on), state: m.refund.state }, permissions: m.can })),
  bookings: showBookings(t), serviceFee: sum(t.spends.filter((s) => s.fee), (s) => s.amount), cancelled: t.cancelledAt ? { at: t.cancelledAt, reason: t.cancelReason } : null, reviews: t.reviews,
});
/** If it was called off today: the wallet plus what places give back, shared by what each paid or with the same loss for everyone. The page works it out the same way. */
function callOff(t, evenly) {
  const payers = t.members.filter((m) => m.paid > 0 && !m.refund), paid = sum(payers, (m) => m.paid), back = sum(showBookings(t), (b) => b.returnable), pot = Math.min(paid, Math.max(0, wallet(t).available + cash(t)) + back);
  let parts = payers.map((m) => (evenly ? m.paid : Math.floor((m.paid * pot) / (paid || 1))));
  if (evenly) { let loss = paid - pot, open = payers.map((_, i) => i); while (loss > 0 && open.length) { const each = Math.max(1, Math.floor(loss / open.length)); open.forEach((i) => { const cut = Math.min(each, parts[i], loss); parts[i] -= cut; loss -= cut; }); open = open.filter((i) => parts[i] > 0); } }
  else { let odd = pot - sum(parts, (x) => x); for (let i = 0; odd > 0 && parts.length; i = (i + 1) % parts.length) { const one = Math.min(1, odd); parts[i] = cents(parts[i] + one); odd = cents(odd - one); } }
  t.returned += back;
  payers.forEach((m, i) => { if (parts[i]) { m.refund = { amount: parts[i], on: today(), state: "SENT" }; t.refunds.push({ memberId: m.id, name: m.name, amount: parts[i] }); } });
}
function showSettlement(t) {
  const w = wallet(t), debts = new Map();
  for (const s of t.splits) if (s.paidBy !== "WALLET") for (const x of s.shares) if (!x.settledAt && x.memberId !== s.paidBy) { const k = `${x.memberId}>${s.paidBy}`; debts.set(k, { fromMemberId: x.memberId, from: nameOf(t, x.memberId), toMemberId: s.paidBy, to: nameOf(t, s.paidBy), amount: cents((debts.get(k)?.amount ?? 0) + x.amount), reason: "Split balance" }); }
  const unpaid = payers(t).filter((m) => shareOf(t, m) > m.paid).map((m) => ({ fromMemberId: m.id, from: m.name, toMemberId: null, to: "Group wallet", amount: cents(shareOf(t, m) - m.paid), reason: "Balance of share" }));
  const left = (m) => cents(m.paid - m.cash - (m.refund?.amount ?? 0)), paid = t.members.filter((m) => left(m) > 0), all = sum(paid, left), refundPreview = w.available > 0 && !t.settledAt ? shareOut(paid.map((m) => ({ memberId: m.id, name: m.name, weight: left(m) })), w.available, all) : [], receipts = [...t.spends.filter((s) => !s.fee), ...t.splits.filter((s) => s.paidBy === "WALLET")];
  return { state: t.settledAt ? "SETTLED" : over(t) ? "READY" : "NOT_READY", checklist: { bookings: { count: t.spends.filter((s) => s.booking).length, spent: sum(t.spends.filter((s) => s.booking), (s) => s.amount) }, receipts: { attached: receipts.filter((s) => s.receipt).length, total: receipts.length } }, whoOwesWhom: [...debts.values(), ...unpaid], leftover: { amount: w.available, refundPreview, recipients: refundPreview.length }, refunds: t.refunds, totals: { groupSpent: w.spent, averagePerPerson: cents(w.spent / Math.max(1, going(t).length)), paidFromAbroad: [...new Set(t.members.flatMap((m) => (m.payCurrency && m.payCurrency !== t.currency ? [m.payCurrency] : [])))] }, leftoverAction: t.leftoverAction };
}
const dayOf = (t, n) => (t.startDate ? shift(t.startDate, n - 1) : null);
const showPlan = (t, { who: _, ...p }) => { const list = who(t, { ...p, who: _ }); return { ...p, date: midnight(dayOf(t, p.day)), amount: costOf(t, { ...p, who: _ }), going: list.length, attendees: list.map((id) => ({ id, name: nameOf(t, id) })) }; };
const showItinerary = (t) => ({ days: t.startDate && t.endDate ? Array.from({ length: Math.round((new Date(midnight(t.endDate)) - new Date(midnight(t.startDate))) / 864e5) + 1 }, (_, i) => ({ day: i + 1, date: midnight(dayOf(t, i + 1)) })) : [], items: [...t.plans].sort((a, b) => a.day - b.day || (a.time ?? "").localeCompare(b.time ?? "")).map((p) => showPlan(t, p)), soloBookings: { count: t.plans.filter((p) => p.needsSpots > 0).length, forPeople: 1 }, import: t.import });
const showRooms = (t) => ({ splitRoomCostByOccupants: t.roomSplit, rooms: t.rooms.map(({ who: list, ...r }) => ({ ...r, checkIn: midnight(r.checkIn), checkOut: midnight(r.checkOut), occupants: list.map((id) => ({ id })) })) });
function showDocs(t) {
  const has = (type, id) => t.documents.some((d) => d.docType === type && d.owner === id), coming = t.members.filter((m) => m.rsvp !== "DECLINED");
  return { settings: t.docSettings, documents: [...t.documents].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ owner, by, ...d }) => ({ ...d, uploadedBy: nameOf(t, by), ownerMemberId: owner, ownerName: nameOf(t, owner), fileUrl: `${WEB}/og-image.png` })), required: t.docSettings.requiredDocTypes.map((docType) => ({ docType, uploaded: coming.filter((m) => has(docType, m.id)).map(({ id }) => ({ id })), missing: coming.filter((m) => !has(docType, m.id)).map(({ id }) => ({ id })) })) };
}
const showChecklist = (t) => { const coming = t.members.filter((m) => m.rsvp !== "DECLINED"); return { items: t.checklist.map((i, n) => (i.everyone ? { id: i.id, title: i.title, assigneeMemberId: null, sortOrder: n, forEveryone: true, isDone: coming.every((m) => i.everyone.includes(m.id)), doneByMe: i.everyone.includes("you"), outOf: coming.length, doneBy: i.everyone.flatMap((id) => (find(t, id) ? [{ id, name: nameOf(t, id) }] : [])) } : { id: i.id, title: i.title, assigneeMemberId: i.who ?? null, sortOrder: n, forEveryone: false, isDone: i.isDone })) }; };
const showMessage = (t, { from, ...m }) => ({ ...m, body: m.deleted ? null : m.body, sender: from ? { memberId: find(t, from) ? from : null, name: nameOf(t, from) ?? "Someone who left" } : null });
function showReadiness(t) {
  const items = [], add = (key, status, title, detail, action = null) => items.push({ key, status, title, detail, action: status === "OK" ? null : action });
  const quiet = t.members.filter((m) => m.rsvp === "PENDING" || m.rsvp === "MAYBE"), behind = late(t), held = t.plans.filter((p) => p.status === "HELD"), sign = t.plans.filter((p) => p.status === "NEEDS_APPROVAL"), docs = showDocs(t).required, homeless = t.members.filter((m) => m.rsvp !== "DECLINED" && !t.rooms.some((r) => r.who.includes(m.id))), open = t.disputes.filter((d) => d.status === "OPEN");
  add("WALLET", t.walletSetUp ? "OK" : "WARN", "Group wallet", t.walletSetUp ? "Set up, with payment dates" : "Set how much everyone pays, and when", "WALLET_SETUP");
  add("RSVPS", quiet.length ? "WARN" : "OK", "RSVPs", quiet.length ? `${names(quiet.map((m) => first(m.name)))} ${quiet.length === 1 ? "hasn’t" : "haven’t"} said yes or no` : "Everyone has answered", "REMIND_RSVP");
  add("PAYMENTS", behind.length ? "FAIL" : "OK", "Payments", behind.length ? `${names(behind.map((m) => first(m.name)))} ${behind.length === 1 ? "is" : "are"} late, ${money(sum(behind, (m) => lateBy(t, m)), t.currency)} between them` : "Nobody is late", "REMIND_PAYMENT");
  if (docs.length) { const miss = new Set(docs.flatMap((d) => d.missing.map((m) => m.id))); add("DOCUMENTS", miss.size ? "WARN" : "OK", "Documents", miss.size ? `${some(miss.size, "person is", "people are")} missing something you asked for` : "All in", "REQUEST_DOCUMENTS"); }
  add("ROOMS", !t.rooms.length || homeless.length ? "WARN" : "OK", "Rooms", !t.rooms.length ? "No rooms added yet" : homeless.length ? `${names(homeless.map((m) => first(m.name)))} ${homeless.length === 1 ? "has" : "have"} no bed yet` : "Everyone has a bed", t.rooms.length ? "ASSIGN_ROOMS" : "ADD_ROOM");
  add("PLANS", sign.length || held.length ? "WARN" : "OK", "Bookings", sign.length ? `${some(sign.length, "plan needs", "plans need")} your say-so` : held.length ? `${some(held.length, "booking is", "bookings are")} on hold, not paid for` : "Nothing waiting", sign.length ? "APPROVE_PLANS" : "LOCK_PLANS");
  add("REQUESTS", t.requests.length ? "WARN" : "OK", "Requests to join", t.requests.length ? `${names(t.requests.map((r) => first(r.name)))} would like to come` : "Nobody is waiting", "REVIEW_JOIN_REQUESTS");
  if (open.length) add("DISPUTES", "FAIL", "Problems raised", `${names(open.map((d) => first(d.raisedBy)))} ${open.length === 1 ? "has" : "have"} raised a problem with a payment`, "RESOLVE_DISPUTES");
  const rank = { FAIL: 0, WARN: 1, OK: 2 };
  return { ready: items.every((i) => i.status === "OK"), items, actions: items.filter((i) => i.status !== "OK").sort((a, b) => rank[a.status] - rank[b.status]) };
}
const fill = (t, text, m) => text.replaceAll("{first name}", first(m.name)).replaceAll("{amount owed}", money(cents(Math.max(0, shareOf(t, m) - m.paid)), t.currency)).replaceAll("{due date}", new Date(midnight(toCome(t, m)[0]?.on ?? today())).toLocaleDateString("en-GB", { day: "numeric", month: "short" })).replaceAll("{deadline}", t.rsvpDeadline ? new Date(midnight(t.rsvpDeadline)).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "soon");
const reached = (t, b) => (b.memberIds ?? []).map((id) => find(t, id)).filter((m) => m && (!b.onlyUnanswered || ["PENDING", "MAYBE"].includes(m.rsvp)));

/* ---------- Things to find and copy ---------- */
const OFFERINGS = [
  { offeringId: "of-roof", vendorName: "Rooftop at Woodbrook", branchId: "b1", title: "Rooftop fete, early ticket", category: "EXPERIENCE", summary: "Entry before 11pm and one drink", imageUrl: PHOTO("party"), location: "Woodbrook, Port of Spain", unitPrice: 60, priceUnit: "PER_PERSON", perPerson: true },
  { offeringId: "of-fish", vendorName: "Maracas Fish House", branchId: "b1", title: "Bake and shark lunch", category: "FOOD", summary: "Bake and shark, sides and a cold drink", imageUrl: PHOTO("table"), location: "Maracas Bay", unitPrice: 24, priceUnit: "PER_PERSON", perPerson: true },
  { offeringId: "of-boat", vendorName: "Down the Islands", branchId: "b2", title: "Half a day on a boat", category: "EXPERIENCE", summary: "Captain, snorkels and a cooler", imageUrl: PHOTO("hammock"), location: "Chaguaramas", unitPrice: 640, priceUnit: "PER_BOAT", perPerson: false },
  { offeringId: "of-hotel", vendorName: "Savannah House", branchId: "b1", title: "Twin room by the Savannah", category: "STAY", summary: "Two beds, breakfast included", imageUrl: PHOTO("hotel"), location: "Port of Spain", unitPrice: 180, priceUnit: "PER_NIGHT", perPerson: false },
];
const SOLO = [
  { id: "solo-cape", title: "Cape Town, just me", destination: "Cape Town", startDate: midnight("2027-04-02"), endDate: midnight("2027-04-05"), days: 4, statusLabel: "Upcoming", plans: 5, booked: 2, allUsed: false },
  { id: "solo-zanzibar", title: "Zanzibar in July", destination: "Zanzibar", startDate: midnight("2027-07-09"), endDate: midnight("2027-07-14"), days: 6, statusLabel: "Draft", plans: 3, booked: 0, allUsed: false },
  { id: "solo-lisbon", title: "Lisbon last spring", destination: "Lisbon", startDate: midnight("2026-04-10"), endDate: midnight("2026-04-13"), days: 4, statusLabel: "Past", plans: 4, booked: 4, allUsed: true },
];
const booked = (label, note = null) => ({ state: "BOOKED", label, note }), open = { state: "NOT_BOOKED", label: "Not booked", note: null };
const SOLO_DAYS = [
  { day: 1, plans: [{ id: "sp-1", time: "14:00", title: "Check in by the Waterfront", category: "STAY", perPerson: 92000, booking: booked("Booked for 1", "You’d need more beds for the group") }, { id: "sp-2", time: "19:00", title: "Dinner in Bo-Kaap", category: "FOOD", perPerson: 28000, booking: open }] },
  { day: 2, plans: [{ id: "sp-3", time: "09:00", title: "Table Mountain, first cable car", category: "EXPERIENCE", perPerson: 34000, booking: booked("Booked for 1") }] },
  { day: 3, plans: [{ id: "sp-4", time: "10:00", title: "Winelands by tram", category: "EXPERIENCE", perPerson: 41000, booking: open }] },
  { day: 4, plans: [{ id: "sp-5", time: "11:00", title: "Muizenberg, bright huts and a swim", category: "EXPERIENCE", perPerson: 0, booking: open }] },
];
const LISTS = [{ id: "tpl-carnival", title: "Carnival", description: "What people forget, every year", items: 4 }, { id: "tpl-abroad", title: "Going abroad", description: "Papers, money and phones", items: 5 }, { id: "tpl-house", title: "Sharing a house", description: "Keys, food and who sleeps where", items: 3 }];
const LIST_ITEMS = { "tpl-carnival": ["Sunscreen", "Shoes you don’t mind losing", "Ear plugs", "Small bag that zips"], "tpl-abroad": ["Check passport dates", "Travel insurance", "Tell your bank", "eSIM", "Plug adapters"], "tpl-house": ["Who has the keys", "First night’s food", "Quiet hours"] };

/* ---------- Requests, one set for each trip ---------- */
const ON_TRIP = {
  "GET ": (t) => showTrip(t),
  "PATCH ": (t, { body: { publish, ...b } }) => { Object.assign(t, b, b.rsvpDeadline !== undefined && { rsvpDeadline: b.rsvpDeadline?.slice(0, 10) ?? null }); if (publish) { t.status = "COLLECTING"; t.hidden = false; const asked = t.members.length - 1; log(t, "TRIP", asked ? `You published the trip and invited ${some(asked, "person", "people")}` : "You published the trip"); } return { id: t.id }; },
  "DELETE ": (t) => { trips.delete(t.id); return {}; },
  "POST /cancel": (t, { body }) => { callOff(t, body.shareLoss === "EVENLY"); t.status = "CANCELLED"; t.cancelledAt = now(); t.cancelReason = body.reason ?? null; log(t, "CANCELLED", "You cancelled the trip"); return {}; },
  "GET /activity": (t, { query }) => t.activity.slice(0, +(query.limit ?? 50)),
  "GET /readiness": showReadiness,
  "GET /disputes": (t) => ({ open: t.disputes.filter((d) => d.status === "OPEN").length, disputes: t.disputes }),
  "PATCH /disputes/:x": (t, { params, body }) => { const d = t.disputes.find((y) => y.id === params.x); Object.assign(d, body, { resolvedAt: now() }); log(t, "DISPUTE", `You ${body.status === "RESOLVED" ? "sorted out" : "closed"} ${first(d.raisedBy)}’s problem`); return d; },
  "GET /reminders": (t) => ({ reminders: t.reminders.map(({ who: list, ...r }) => ({ ...r, recipients: list.map((id) => ({ memberId: id, name: nameOf(t, id) })) })), automatic: t.automatic.map(({ who: id, ...a }) => ({ ...a, memberId: id, name: nameOf(t, id) })) }),
  "POST /reminders": (t, { body }) => { const to = reached(t, body); t.reminders.unshift({ id: newId("r"), kind: body.kind, message: body.message, channels: body.channels, who: to.map((m) => m.id), docTypes: [], repeatEveryDays: body.repeatEveryDays, stopAt: endOf(body.stopAt), stoppedAt: null, lastSentAt: now(), createdAt: now() }); log(t, "REMINDER", `You reminded ${names(to.slice(0, 3).map((m) => first(m.name)))}${to.length > 3 ? ` and ${to.length - 3} more` : ""}`); return { sentTo: to.length }; },
  "POST /reminders/preview": (t, { body }) => { const to = reached(t, body); return { count: to.length, messages: to.slice(0, 3).map((m) => ({ memberId: m.id, name: m.name, text: fill(t, body.message, m), sms: fill(t, body.message, m) })) }; },
  "GET /members": showMembers,
  "POST /members": (t, { body }) => {
    const fresh = body.invitees.filter((i) => !t.members.some((m) => (i.email && m.email === i.email) || (i.phoneNumber && m.phoneNumber === i.phoneNumber)));
    for (const i of fresh) t.members.push(person({ id: newId("m"), name: i.name, userId: null, email: i.email ?? null, phoneNumber: i.phoneNumber ?? null, role: body.role ?? "INVITEE", rsvp: "PENDING", rsvpBy: body.rsvpBy ?? null, addedAt: today(), lastActiveAt: null }));
    if (fresh.length) log(t, "MEMBER_ADDED", `You invited ${names(fresh.slice(0, 3).map((i) => first(i.name)))}${fresh.length > 3 ? ` and ${fresh.length - 3} more` : ""}`);
    return { invited: fresh.length, skippedDuplicates: body.invitees.length - fresh.length };
  },
  "PATCH /members/:x": (t, { params, body: { permissions, ...b } }) => Object.assign(find(t, params.x), b, b.role === "MEMBER" && { can: null }, permissions && { can: permissions }),
  "GET /payments": showPayments,
  "POST /payments": (t, { body: b }) => { const m = find(t, b.memberId); m.paid = cents(m.paid + b.amount); m.cash = cents(m.cash + b.amount); m.history.push({ on: b.paidOn, amount: b.amount, how: b.method }); if (m.bank?.state === "RETURNED") m.bank = null; log(t, "PAYMENT", `You recorded ${money(b.amount, t.currency)} from ${m.id === "you" ? "yourself" : first(m.name)}`); return {}; },
  "POST /wallet/cash": (t) => { const n = cash(t); t.members.forEach((m) => { m.cash = 0; }); log(t, "WALLET", `You put ${money(n, t.currency)} of cash in the wallet`); return { amount: n }; },
  "PUT /members/:x/dues": (t, { params, body: b }) => { const m = find(t, params.x), sent = m.paid + m.waiting; m.dues = [...(sent ? [{ dueDate: today(), amount: sent }] : []), ...b.dues]; m.planned = true; m.onPlan = b.inParts; log(t, "PAYMENT", `You changed when ${first(m.name)} pays`); return {}; },
  "POST /members/:x/refund": (t, { params, body: b }) => {
    const m = find(t, params.x), was = m.rsvp, gap = cents(shareOf(t, m) - (m.paid - b.amount)), rest = t.members.filter((y) => y !== m && y.rsvp !== "DECLINED" && !y.isExempt);
    Object.assign(m, { rsvp: "DECLINED", out: m.out ?? { on: today(), said: null }, bank: null, waiting: 0, refund: { amount: b.amount, on: today(), state: "SENT" } });
    if (b.amount) t.refunds.push({ memberId: m.id, name: m.name, amount: b.amount });
    t.rooms.forEach((r) => { r.who = r.who.filter((id) => id !== m.id); }); t.plans.forEach((p) => { p.who = p.who?.filter((id) => id !== m.id) ?? null; });
    if (b.cover === "SHARE" && rest.length) { const each = Math.ceil(gap / rest.length); rest.forEach((y) => { const base = y.share ?? t.budgetPerPerson, dues = (y.dues ?? datesFor(t, y)).map((d) => ({ dueDate: d.dueDate, amount: y.dues ? d.amount : (d.amount * base) / (t.budgetPerPerson || base) })); if (dues.length) dues.at(-1).amount += each; y.share = base + each; y.dues = dues; y.planned = true; }); }
    log(t, "REFUND", b.amount ? `You sent ${money(b.amount, t.currency)} back to ${first(m.name)}` : `${first(m.name)} is off the trip`); return { was };
  },
  "POST /hand-over": (t, { body }) => { find(t, "you").role = "CO_ORGANIZER"; find(t, "you").can = EVERYTHING; Object.assign(find(t, body.memberId), { role: "ORGANIZER", can: null }); log(t, "TRIP", `${first(nameOf(t, body.memberId))} runs this trip now`); return {}; },
  "POST /reviews/ask": (t, { body }) => { t.reviews = { askedAt: now(), done: t.reviews?.done ?? [], bookingIds: body.bookingIds }; return {}; },
  "POST /copy": (t, { body: b }) => {
    let id = slug(b.name) || "trip"; while (trips.has(id)) id += "-2";
    const gap = Math.round((new Date(midnight(b.startDate)) - new Date(midnight(t.startDate))) / 864e5), move = (on) => (on ? shift(on, gap) : null), has = (part) => b.include.includes(part), dates = t.schedule.map((x) => ({ ...x, id: newId("i"), dueDate: move(x.dueDate) })), late = dates.some((x) => past(x.dueDate));
    const copy = base({ id, name: b.name, destination: t.destination, cities: t.cities, startDate: b.startDate, endDate: move(t.endDate), coverImageUrl: t.coverImageUrl, currency: t.currency, acceptedCurrencies: t.acceptedCurrencies, note: t.note, budgetPerPerson: t.budgetPerPerson, maxGroupSize: t.maxGroupSize ?? Math.max(2, t.members.length), requireJoinApproval: t.requireJoinApproval, trustedContacts: t.trustedContacts, status: "DRAFT", made: true });
    if (has("PEOPLE")) copy.members.push(...t.members.filter((m) => m.id !== "you" && m.rsvp !== "DECLINED").map((m) => person({ id: m.id, name: m.name, userId: m.userId, email: m.email, phoneNumber: m.phoneNumber, role: has("CO_ORGANIZERS") && m.role === "CO_ORGANIZER" ? "CO_ORGANIZER" : "INVITEE", can: has("CO_ORGANIZERS") ? m.can : null, rsvp: "PENDING", lastActiveAt: null })));
    if (has("PLAN")) copy.plans = t.plans.filter((p) => p.status !== "IN_POLL").map((p) => plan({ id: newId("p"), day: p.day, time: p.time, title: p.title, category: p.category, unitPrice: p.unitPrice, perPerson: p.perPerson, paymentMode: p.paymentMode, offeringId: p.offeringId, sourceLabel: p.sourceLabel }));
    if (has("PAYMENT_DATES") && !late && dates.length) { copy.schedule = dates; copy.walletSetUp = true; }
    if (has("ROOMS")) copy.rooms = t.rooms.map((r) => room({ id: newId("room"), name: r.name, roomType: r.roomType, pricePerNight: r.pricePerNight, capacity: r.capacity, who: has("PEOPLE") ? r.who.filter((x) => find(copy, x)) : [] }));
    if (has("CHECKLIST")) copy.checklist = t.checklist.map((c) => ({ id: newId("c"), title: c.title, ...(c.everyone ? { everyone: [] } : { who: null, isDone: false }) }));
    copy.activity = [{ at: now(), type: "TRIP", text: `You copied ${t.name}` }]; add(copy); return { id };
  },
  "DELETE /members/:x": (t, { params }) => { const m = find(t, params.x); t.members = t.members.filter((y) => y !== m); t.rooms.forEach((r) => { r.who = r.who.filter((id) => id !== m.id); }); t.documents = t.documents.filter((d) => d.owner !== m.id); log(t, "MEMBER_REMOVED", `You took ${first(m.name)} off the trip`); return {}; },
  "GET /join-requests": (t) => t.requests,
  "POST /join-requests/:x": (t, { params, body }) => { const r = t.requests.find((y) => y.id === params.x); t.requests = t.requests.filter((y) => y !== r); if (body.decision === "APPROVE") { const id = slug(first(r.name)); t.members.push(person({ id, name: r.name, addedAt: today(), lastActiveAt: now() })); } log(t, "JOIN_REQUEST", `You said ${body.decision === "APPROVE" ? "yes" : "no"} to ${first(r.name)}`); return {}; },
  "PATCH /invite-link": (t, { body }) => {
    if (body.expiry) { t.expiry = body.expiry; t.expiresAt = body.expiresAt; }
    if (body.code) t.code = body.code;
    return link(t);
  },
  "POST /invite-link/reset": (t) => { t.code = newId("j").slice(2, 12); t.opens = 0; return link(t); },

  "GET /wallet": showWallet,
  "PUT /wallet": (t, { body: b }) => {
    for (const k of ["contributionMode", "autoCharge", "autoChargePaused", "autoReminders"]) if (b[k] !== undefined) t.plan[k] = b[k];
    if (b.coOrganizerSpendLimit !== undefined) t.spendLimit = b.coOrganizerSpendLimit;
    if (b.perPerson !== undefined) { t.budgetPerPerson = b.perPerson; t.walletSetUp = true; t.members.forEach((m) => { m.share = b.contributionMode === "CUSTOM" ? (b.customShares?.find((s) => s.memberId === m.id)?.amount ?? null) : null; }); }
    if (b.installments) { t.schedule = b.installments.map((i) => ({ id: newId("i"), ...i })); t.members.forEach((m) => { m.dues = null; }); }
    if (b.requiredMemberIds) t.members.forEach((m) => { m.isExempt = !b.requiredMemberIds.includes(m.id); });
    log(t, "WALLET", "You changed the group wallet"); return showWallet(t);
  },
  "POST /wallet/contribute": (t, { body }) => { const me = find(t, "you"); me.paid = cents(me.paid + body.amount); me.history.push({ on: today(), amount: body.amount, how: "BRDRS Wallet" }); log(t, "PAYMENT", `You paid ${money(body.amount, t.currency)}`); return { amount: body.amount, debited: body.amount }; },
  "POST /wallet/spend": (t, { body }) => { t.spends.push({ amount: body.amount, title: body.description, booking: true, receipt: !!body.receiptKey }); log(t, "WALLET", `You spent ${money(body.amount, t.currency)} on ${body.description}`); return {}; },
  "GET /ledger": showLedger,
  "PATCH /ledger/settings": (t, { body }) => Object.assign(t.ledger, Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))),
  "POST /ledger/nudge": (t, { body }) => { const m = find(t, body.memberId); m.nudgedAt = now(); log(t, "REMINDER", `You nudged ${first(m.name)}`); return { lastNudgedAt: m.nudgedAt }; },
  "GET /ledger/export": (t) => ({ $raw: ["Name,Paid in,Share", ...t.members.map((m) => `${m.name},${m.paid},${shareOf(t, m)}`)].join("\n") }),
  "GET /splits": showSplits,
  "POST /splits": (t, { body: b }) => {
    const id = newId("s"), list = b.customAmounts ?? b.participantIds.map((memberId, i, all) => { const c = Math.round(b.totalAmount * 100), each = Math.floor(c / all.length); return { memberId, amount: (each + (i < c - each * all.length ? 1 : 0)) / 100 }; }), payer = b.paidFromWallet ? "WALLET" : b.paidByMemberId;
    t.splits.push({ id, title: b.title, totalAmount: b.totalAmount, method: b.method, paidBy: payer, createdAt: now(), spentOn: b.spentOn, receipt: !!b.receiptKey, shares: list.map((s) => share(s.memberId, s.amount, payer === "WALLET" || s.memberId === payer)) });
    t.chat.messages.push(say(payer === "WALLET" ? "you" : payer, null, now(), { type: "SPLIT", metadata: { splitId: id } })); log(t, "SPLIT", `${payer === "you" || payer === "WALLET" ? "You" : first(nameOf(t, payer))} split ${money(b.totalAmount, t.currency)} for ${b.title}`); return { id };
  },
  "PATCH /splits/:x": (t, { params, body }) => { const s = t.splits.find((y) => y.id === params.x); if (body.title) s.title = body.title; if (body.spentOn) s.spentOn = body.spentOn; if (body.receiptKey !== undefined) s.receipt = !!body.receiptKey; return {}; },
  "DELETE /splits/:x": (t, { params }) => { t.splits = t.splits.filter((s) => s.id !== params.x); t.chat.messages.forEach((m) => { if (m.metadata?.splitId === params.x) m.metadata = { removed: true }; }); return {}; },
  "POST /splits/:x/shares/:y/confirm": (t, { params }) => Object.assign(oneShare(t, params), { settledAt: now(), confirmedManually: true }),
  "POST /splits/:x/shares/:y/unconfirm": (t, { params }) => Object.assign(oneShare(t, params), { settledAt: null, confirmedManually: false }),
  "POST /splits/:x/shares/:y/pay": (t, { params }) => Object.assign(oneShare(t, params), { settledAt: now() }),
  "GET /settlement": showSettlement,
  "POST /settlement/close": (t) => { t.refunds.push(...showSettlement(t).leftover.refundPreview); t.leftoverAction = "REFUND_EVENLY"; t.settledAt = now(); t.status = "SETTLED"; log(t, "SETTLED", "You closed the trip"); return showSettlement(t); },

  "GET /itinerary": showItinerary,
  "POST /itinerary/items": (t, { body: b }) => {
    const o = OFFERINGS.find((x) => x.offeringId === b.offeringId), p = plan({ id: newId("p"), day: b.day, time: b.time ?? null, title: b.title, category: b.category, unitPrice: o ? o.unitPrice : (b.unitPrice ?? null), perPerson: o ? o.perPerson : true, paymentMode: b.paymentMode, who: b.attendeeMemberIds ?? null, offeringId: b.offeringId ?? null, sourceLabel: o?.vendorName ?? null, bookingRef: b.bookingRef ?? null, holdExpiresAt: b.holdSpots ? new Date(Date.now() + 48 * 36e5).toISOString() : null });
    if (b.alreadyBooked) Object.assign(p, { status: "LOCKED", bookedElsewhere: true }); t.plans.push(p); log(t, "ITINERARY", `You added ${p.title}`); return { id: p.id };
  },
  "PATCH /itinerary/items/:x": (t, { params, body }) => Object.assign(onePlan(t, params), body),
  "DELETE /itinerary/items/:x": (t, { params }) => { const p = onePlan(t, params); t.plans = t.plans.filter((y) => y !== p); t.polls = t.polls.filter((q) => q.id !== p.pollId); return {}; },
  "PUT /itinerary/items/:x/attendance": (t, { params, body }) => { const p = onePlan(t, params), set = new Set(who(t, p)); body.memberIds.forEach((id) => (body.going ? set.add(id) : set.delete(id))); p.who = [...set]; return {}; },
  "POST /itinerary/items/:x/approve": (t, { params }) => { onePlan(t, params).status = "HELD"; log(t, "ITINERARY", `You approved ${onePlan(t, params).title}`); return {}; },
  "GET /itinerary/search": (t, { query }) => ({ items: OFFERINGS.filter((o) => !query.q || `${o.title} ${o.vendorName} ${o.location} ${o.summary}`.toLowerCase().includes(query.q.toLowerCase())).map((o) => { const n = +(query.going ?? going(t).length), total = o.perPerson ? o.unitPrice * n : o.unitPrice; return { ...o, total, freeCancellationUntil: query.day ? `${dayOf(t, +query.day - 2)}T12:00:00.000Z` : null, overApprovalLimit: false }; }) }),
  "GET /itinerary/lock-preview": (t, { query }) => {
    const picked = (query.itemIds ?? "").split(",").map((id) => t.plans.find((p) => p.id === id)).filter(Boolean), quiet = t.members.filter((m) => m.rsvp === "PENDING"), unpaid = payers(t).filter((m) => m.paid < shareOf(t, m));
    return { bookings: picked.map((p) => ({ id: p.id, going: who(t, p).length, unitPrice: p.unitPrice, perPerson: p.perPerson, amount: costOf(t, p), paymentMode: p.paymentMode, youApprove: p.status === "NEEDS_APPROVAL", blockedReason: null })), wallet: { available: wallet(t).available }, checks: [{ key: "RSVPS", status: quiet.length ? "WARN" : "OK", title: quiet.length ? `${some(quiet.length, "person hasn’t", "people haven’t")} answered` : "Everyone has answered", detail: quiet.length ? names(quiet.map((m) => first(m.name))) : "You know who you’re booking for" }, { key: "PAYMENTS", status: unpaid.length ? "WARN" : "OK", title: unpaid.length ? `${some(unpaid.length, "person", "people")} still to pay in full` : "Everyone has paid", detail: `${money(collected(t), t.currency)} of ${money(target(t), t.currency)} is in` }], modes: [{ key: "NOW", description: "Pay for them now from the group wallet" }, { key: "WHEN_ALL_PAID", description: "Wait, and lock them as soon as everyone going has paid" }] };
  },
  "POST /itinerary/lock": (t, { body }) => {
    const result = { locked: [], failed: [], scheduled: [], charged: 0 };
    for (const id of body.itemIds) { const p = t.plans.find((x) => x.id === id), cost = costOf(t, p); if (body.mode === "WHEN_ALL_PAID") { p.autoLock = true; result.scheduled.push(id); } else if (p.paymentMode === "GROUP_WALLET" && cost > wallet(t).available) result.failed.push({ itemId: id, title: p.title, reason: `It costs ${money(cost, t.currency)} and the wallet has ${money(wallet(t).available, t.currency)}` }); else { p.status = "LOCKED"; p.holdExpiresAt = null; p.bookingRef ??= `BRD-${1000 + ids++}`; if (p.paymentMode === "GROUP_WALLET" && cost) { t.spends.push({ planId: p.id, amount: cost, title: p.title, booking: true, receipt: true }); result.charged += cost; } result.locked.push({ itemId: id }); log(t, "ITINERARY", `You locked ${p.title}`); } }
    return result;
  },
  "GET /polls": (t) => ({ polls: [...t.polls].sort((a, b) => (a.status === b.status ? 0 : a.status === "OPEN" ? -1 : 1)).map((p) => ({ ...p, outOf: voters(t).length, voted: Math.min(p.voted, voters(t).length) })) }),
  "POST /polls": (t, { body: b }) => { const id = newId("q"); t.polls.unshift({ id, title: b.title, type: b.type, day: b.day ?? 1, status: "OPEN", closesAt: b.closesAt, expired: false, autoAddWinner: b.autoAddWinner, createdBy: "Zainab Musa", closedAt: null, voted: 0, winningOptionId: null, options: b.options.map(toOption) }); if (b.addToItinerary) t.plans.push(plan({ id: newId("p"), day: b.day, time: b.time, title: b.title, category: b.options[0]?.category ?? "OTHER", status: "IN_POLL", perPerson: true, pollId: id })); log(t, "POLL", `You started a poll: ${b.title}`); return { id }; },
  "DELETE /polls/:x": (t, { params }) => { const p = onePoll(t, params); t.polls = t.polls.filter((y) => y !== p); if (p.status === "OPEN") t.plans = t.plans.filter((y) => y.pollId !== p.id); return {}; },
  "POST /polls/:x/options": (t, { params, body }) => { onePoll(t, params).options.push(toOption(body)); return {}; },
  "POST /polls/:x/close": (t, { params, body }) => { const p = onePoll(t, params), win = p.options.find((o) => o.id === body.optionId) ?? [...p.options].sort((a, b) => b.votes - a.votes)[0], item = t.plans.find((y) => y.pollId === p.id); Object.assign(p, { status: "CLOSED", closedAt: now(), winningOptionId: win.id }); if (item) Object.assign(item, { status: "HELD", title: win.label, unitPrice: win.priceFrom }); log(t, "POLL", `${win.label} won the vote`); return {}; },
  "POST /polls/:x/remind": (t, { params }) => ({ reminded: Math.max(0, voters(t).length - onePoll(t, params).voted) }),
  "POST /import/undo": (t) => { t.plans = t.plans.filter((p) => !p.imported); t.polls = []; t.import = null; return {}; },

  "GET /rooms": showRooms,
  "POST /rooms": (t, { body: b }) => { const id = newId("room"); t.rooms.push(room({ id, name: b.name, roomType: b.roomType, pricePerNight: b.pricePerNight, capacity: b.capacity, checkIn: b.checkIn ?? null, checkOut: b.checkOut ?? null, offeringId: b.offeringId ?? null })); log(t, "ROOM", `You added ${b.name}`); return { id }; },
  "GET /rooms/options": (t) => ({ hotels: t.id === "lagos-with-the-lot" ? [{ planId: "house", name: "The Gold House", roomTypes: [{ offeringId: "of-gold-house", name: "Twin room", bedType: "Two singles", sleeps: 2, pricePerNight: 130000, roomsLeft: 1 }] }] : [] }),
  "PATCH /rooms/settings": (t, { body }) => { t.roomSplit = body.splitRoomCostByOccupants; return {}; },
  "PATCH /rooms/:x": (t, { params, body }) => Object.assign(t.rooms.find((r) => r.id === params.x), body, body.checkIn !== undefined && { checkIn: body.checkIn?.slice(0, 10) ?? null, checkOut: body.checkOut?.slice(0, 10) ?? null }),
  "DELETE /rooms/:x": (t, { params }) => { t.rooms = t.rooms.filter((r) => r.id !== params.x); return {}; },
  "PUT /rooms/:x/occupants": (t, { params, body }) => { t.rooms.forEach((r) => { r.who = r.who.filter((id) => id !== body.memberId); if (r.id === params.x) r.who.push(body.memberId); }); return {}; },
  "DELETE /rooms/assignments/:x": (t, { params }) => { t.rooms.forEach((r) => { r.who = r.who.filter((id) => id !== params.x); }); return {}; },
  "GET /documents": showDocs,
  "POST /documents": (t, { body: b }) => { const owner = b.ownerMemberId ?? "you"; t.documents.push(doc({ id: newId("d"), title: b.title, fileKind: b.fileKind, docType: b.docType, visibility: ["PASSPORT", "VISA"].includes(b.docType) ? "ORGANIZERS" : b.visibility, fileSize: b.fileSize, owner, by: "you", createdAt: now() })); log(t, "DOCUMENT", `You added ${b.title}`); return {}; },
  "PATCH /documents/settings": (t, { body }) => Object.assign(t.docSettings, Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => slug(x).replace(/-/g, "_").toUpperCase()) : v]))),
  "POST /documents/request": (t, { body: b }) => { const has = showDocs(t).required.filter((r) => b.docTypes.includes(r.docType)), missing = new Set(has.flatMap((r) => r.missing.map((m) => m.id))), to = b.memberIds.filter((id) => missing.has(id)); t.reminders.unshift({ id: newId("r"), kind: "DOCUMENTS", message: b.message, channels: b.channels, who: to, docTypes: b.docTypes, repeatEveryDays: b.repeatEveryDays, stopAt: b.uploadBy ?? null, stoppedAt: null, lastSentAt: now(), createdAt: now() }); log(t, "DOCUMENT", `You asked ${some(to.length, "person", "people")} for documents`); return {}; },
  "PATCH /documents/:x": (t, { params, body }) => Object.assign(t.documents.find((d) => d.id === params.x), body),
  "DELETE /documents/:x": (t, { params }) => { t.documents = t.documents.filter((d) => d.id !== params.x); return {}; },
  "GET /documents/:x/link": () => ({ url: `${WEB}/og-image.png` }),
  "POST /documents/:x/review": (t, { params }) => Object.assign(t.documents.find((d) => d.id === params.x), { status: "OK", report: undefined }),
  "GET /checklist": showChecklist,
  "POST /checklist": (t, { body: b }) => { t.checklist.push(b.forEveryone ? { id: newId("c"), title: b.title, everyone: [] } : { id: newId("c"), title: b.title, who: b.assigneeMemberId, isDone: false }); return {}; },
  "POST /checklist/from-template": (t, { body }) => { const all = LIST_ITEMS[body.templateId] ?? [], fresh = all.filter((title) => !t.checklist.some((c) => c.title === title)); fresh.forEach((title) => t.checklist.push({ id: newId("c"), title, who: null, isDone: false })); return { added: fresh.length, skipped: all.length - fresh.length }; },
  "PUT /checklist/:x/tick": (t, { params, body }) => { const i = t.checklist.find((c) => c.id === params.x); i.everyone = i.everyone.filter((id) => id !== "you"); if (body.done) i.everyone.push("you"); return {}; },
  "PATCH /checklist/:x": (t, { params, body }) => { const i = t.checklist.find((c) => c.id === params.x); if (body.isDone !== undefined) i.isDone = body.isDone; if (body.assigneeMemberId !== undefined) i.who = body.assigneeMemberId; return {}; },
  "DELETE /checklist/:x": (t, { params }) => { t.checklist = t.checklist.filter((c) => c.id !== params.x); return {}; },

  "GET /chat": (t, { query: q }) => {
    // Nothing new to report. An empty answer makes the page wait a few seconds before it asks again, instead of asking non-stop.
    if (q.after) return { $raw: { success: true, message: "Nothing new" } };
    const all = t.chat.messages, list = q.q ? all.filter((m) => m.body?.toLowerCase().includes(q.q.toLowerCase())) : q.before ? all.filter((m) => m.createdAt < q.before) : all, page = list.slice(-+(q.limit ?? 30)), pin = all.find((m) => m.id === t.chat.pinnedId);
    return { muted: t.chat.muted, unread: t.chat.unread, pinned: pin && !pin.deleted ? showMessage(t, pin) : null, messages: page.map((m) => showMessage(t, m)), nextBefore: page.length < list.length ? page[0].createdAt : null };
  },
  "GET /chat/shared": (t) => ({ files: t.chat.messages.filter((m) => m.type === "FILE" && !m.deleted).length, locations: t.chat.messages.filter((m) => m.type === "LOCATION" && !m.deleted).length }),
  "POST /chat/messages": (t, { body: b }) => { const m = say("you", b.body ?? null, now(), { type: b.type, metadata: b.file ? { name: b.file.name, size: b.file.size, isPrivate: true, url: `${WEB}/og-image.png` } : null }); t.chat.messages.push(m); return showMessage(t, m); },
  "DELETE /chat/messages/:x": (t, { params }) => { t.chat.messages.find((m) => m.id === params.x).deleted = true; return {}; },
  "POST /chat/messages/:x/pin": (t, { params }) => { t.chat.pinnedId = params.x; return {}; },
  "DELETE /chat/messages/:x/pin": (t) => { t.chat.pinnedId = null; return {}; },
  "PUT /chat/mute": (t, { body }) => { t.chat.muted = body.muted; return {}; },
  "POST /chat/read": (t) => { t.chat.unread = 0; return {}; },
  "POST /announcements": (t, { body: b }) => { const m = say("you", b.body, now(), { type: "ANNOUNCEMENT", audience: b.audience }), to = (b.audience === "UNPAID" ? payers(t).filter((p) => p.paid < shareOf(t, p)) : b.audience === "GOING" ? going(t) : t.members).filter((p) => p.id !== "you"); t.chat.messages.push(m); if (b.pin) t.chat.pinnedId = m.id; return { notified: to.length }; },
};
const oneShare = (t, { x, y }) => t.splits.find((s) => s.id === x).shares.find((s) => s.id === y), onePlan = (t, { x }) => t.plans.find((p) => p.id === x), onePoll = (t, { x }) => t.polls.find((p) => p.id === x);
const toOption = (o) => ({ id: newId("o"), label: o.label, votes: 0, priceFrom: o.offeringId ? (OFFERINGS.find((x) => x.offeringId === o.offeringId)?.unitPrice ?? null) : (o.priceFrom ?? null) });

/* ---------- Everything else ---------- */
const NOTES = () => [
  { id: "n1", title: "Joy Mensah sent a message", body: "My transfer bounced, by the way. Wrong name on the account.", isRead: false, createdAt: minsAgo(50), metadata: { tripId: "carnival-old-girls" } },
  { id: "n2", title: "Grace can’t come to Carnival", body: "She has paid $1,890. Sort out her refund when you’re ready.", isRead: false, createdAt: at(1, "21:14"), metadata: { tripId: "carnival-old-girls", topic: "refund" } },
  { id: "n3", title: "Camille would like to join", body: "She asked to come on Carnival with the Old Girls.", isRead: false, createdAt: at(1, "16:45"), metadata: { tripId: "carnival-old-girls", requestId: "req-camille" } },
  { id: "e1", title: "Two people want a refund for Soca Sunrise", body: "Give it or turn it down in Orders.", isRead: true, createdAt: at(1, "16:20"), metadata: { eventId: "soca-sunrise", topic: "refund" } },
  { id: "n5", title: "A document was reported", body: "Yvonne reported “Free drinks wristbands”.", isRead: true, createdAt: at(1, "14:10"), metadata: { tripId: "carnival-old-girls", docId: "d-party" } },
  { id: "n4", title: "Patrice raised a problem", body: "“I didn’t have any paint”, for $12.", isRead: true, createdAt: at(1, "10:40"), metadata: { tripId: "carnival-old-girls", disputeId: "dis-patrice" } },
  { id: "n10", title: "Answers for Lagos are due in 3 days", body: "Temi, Femi and Nia haven’t said yes or no.", isRead: true, createdAt: at(2, "09:00"), metadata: { tripId: "lagos-with-the-lot", topic: "deadline" } },
  { id: "e2", title: "550 tickets sold for Soca Sunrise", body: "440 to go. 62 of them went this week.", isRead: true, createdAt: at(3, "19:40"), metadata: { eventId: "soca-sunrise", topic: "sales" } },
  { id: "n6", title: "Kezia split $120 with you", body: "Paint and powder for J’ouvert. Your part is $12.", isRead: true, createdAt: at(5, "13:20"), metadata: { tripId: "carnival-old-girls", splitId: "paint" } },
  { id: "n7", title: "Three payments are late", body: "Abena, Tolu and Joy still owe the first part of Carnival. It was due yesterday.", isRead: true, createdAt: at(5, "09:00"), metadata: { tripId: "carnival-old-girls", topic: "late" } },
  { id: "n8", title: "Renée paid $630", body: "She’s up to date with Carnival.", isRead: true, createdAt: at(7, "18:00"), metadata: { tripId: "carnival-old-girls", topic: "paid" } },
  { id: "e3", title: "Early bird has sold out", body: "All 250 went for Soca Sunrise. General is still on sale.", isRead: true, createdAt: new Date("2026-12-05T09:12").toISOString(), metadata: { eventId: "soca-sunrise", topic: "sold-out" } },
  { id: "n9", title: "Everyone has paid for Accra", body: "All £8,640 is in the group wallet.", isRead: true, createdAt: at(39, "19:05"), metadata: { tripId: "accra-class-of-2004", topic: "paid" } },
  { id: "e4", title: "484 people came to First Rain Block Party", body: "85% of your ticket holders, busiest from 6.30pm.", isRead: true, createdAt: new Date("2026-10-25T09:00").toISOString(), metadata: { eventId: "first-rain-block-party", topic: "summary" } },
].map((n) => ({ ...n, recipientId: `to-${n.id}` }));

const trips = new Map();
let notes = [], nobody = false, changedAt = 0;
const HOUR = 36e5;
function begin() {
  trips.clear(); notes = NOTES(); nobody = false; changedAt = 0;
  for (const t of [carnival(), lagos(), accra(), draft(), cancelled()]) add(t);
}
const add = (t) => trips.set(t.id, t);
const tracked = (method, run) => (ctx) => { if (changedAt && Date.now() - changedAt > HOUR) begin(); if (method !== "GET" && !ctx.quiet) changedAt = Date.now(); return run(ctx); };
/** One that isn't here is a 404, like the real thing: the caller turns the error into one. */
const found = (t) => { if (!t) throw new Error("There’s no such trip"); return t; };
const byCode = (code) => found([...trips.values()].find((t) => t.code === code));
const JOIN = {
  "GET /group-trips/join/:code": ({ params }) => { const t = byCode(params.code); return { name: t.name, destination: t.destination, startDate: midnight(t.startDate), endDate: midnight(t.endDate), coverImageUrl: t.coverImageUrl, note: t.note, budgetPerPerson: t.budgetPerPerson, depositAmount: t.depositAmount, depositRefundable: t.depositRefundable, currency: t.currency, organizer: t.members.find((m) => m.role === "ORGANIZER")?.name, requiresApproval: t.requireJoinApproval }; },
  "POST /group-trips/join/:code": ({ params }) => { const t = byCode(params.code); return t.requireJoinApproval && !find(t, "you") ? { status: "REQUESTED", tripId: t.id, requestId: "req-you" } : { status: "MEMBER", tripId: t.id }; },
};
const GENERAL = {
  "GET /practice/reset": () => { begin(); return "Back to the start"; },
  "GET /practice/empty": () => { nobody = true; changedAt = Date.now(); return "No trips until you reset"; },
  "GET /notifications/unread/count": () => ({ count: nobody ? 0 : notes.filter((n) => !n.isRead).length }),
  "GET /notifications": () => ({ notifications: nobody ? [] : notes, total: notes.length }),
  "PATCH /notifications/read/all": () => { notes.forEach((n) => { n.isRead = true; }); changedAt = Date.now(); return {}; },
  "PATCH /notifications/:id/read": ({ params }) => { const n = notes.find((x) => x.recipientId === params.id); if (n) n.isRead = true; changedAt = Date.now(); return {}; },
  "GET /group-trips": tracked("GET", ({ query }) => {
    const list = nobody ? [...trips.values()].filter((t) => t.made) : [...trips.values()].filter((t) => !t.hidden), live = list.filter((t) => t.status !== "DRAFT" && t.status !== "CANCELLED"), next = live.filter((t) => t.startDate && !over(t)).map((t) => t.startDate).sort()[0];
    const byCurrency = [...new Set(live.map((t) => t.currency))].map((currency) => { const mine = live.filter((t) => t.currency === currency), got = sum(mine, collected), want = sum(mine, target); return { currency, collected: got, target: want, percentOfTarget: want ? Math.round((got / want) * 100) : 0 }; });
    return { stats: { upcomingTrips: live.filter((t) => !over(t)).length, nextTripInDays: next ? Math.round((new Date(midnight(next)) - new Date(midnight(today()))) / 864e5) : null, travelersInvited: sum(live, (t) => t.members.length - 1), travelersInvitedThisWeek: list.length ? 5 : 0, joinRequests: sum(live, (t) => t.requests.length), byCurrency }, trips: list.map(listed), pagination: { page: 1, limit: +(query.limit ?? 100), total: list.length } };
  }),
  "POST /group-trips": tracked("POST", ({ body: { isDraft, ...b } }) => { let id = slug(b.name) || "trip"; while (trips.has(id)) id += "-2"; const t = base({ ...b, id, currency: b.currency ?? "NGN", acceptedCurrencies: b.acceptedCurrencies ?? ["NGN"], status: isDraft ? "DRAFT" : "COLLECTING", made: true, rsvpDeadline: b.rsvpDeadline?.slice(0, 10) ?? null }); t.activity = [{ at: now(), type: "TRIP", text: "You made this trip" }]; add(t); return { id }; }),
  "GET /group-trips/checklist-templates": () => LISTS,
  "GET /group-trips/import/sources": () => ({ itineraries: SOLO.filter((s) => !nobody || !s.allUsed) }),
  "POST /group-trips/import/preview": ({ body }) => { const s = SOLO.find((x) => x.id === body.itineraryId), days = !s || s.id === "solo-cape" ? SOLO_DAYS : SOLO_DAYS.slice(0, 2); return { source: { title: s?.title ?? "Cape Town in four days", destination: s?.destination ?? "Cape Town", own: !!s, ownerFirstName: s ? null : "Thandi" }, trip: { startDate: s?.startDate ?? null, endDate: s?.endDate ?? null, currency: "NGN" }, needsDates: !s, days: s ? days : days.map((d) => ({ ...d, plans: d.plans.map((p) => ({ ...p, perPerson: 0, booking: open })) })), notImported: { privateNotes: s ? 2 : 0 } }; },
  "POST /group-trips/import": tracked("POST", ({ body: b }) => {
    let id = slug(b.name) || "trip"; while (trips.has(id)) id += "-2";
    const all = SOLO_DAYS.flatMap((d) => d.plans.map((p) => ({ ...p, day: d.day }))).filter((p) => b.itemIds.includes(p.id)), t = base({ id, name: b.name, destination: SOLO.find((s) => s.id === b.itineraryId)?.destination ?? "Cape Town", startDate: b.startDate.slice(0, 10), endDate: b.endDate.slice(0, 10), status: "DRAFT", currency: "NGN", budgetPerPerson: b.budgetPerPerson ?? 0, made: true });
    t.plans = all.map((p) => { const vote = b.pollItemIds.includes(p.id), poll = vote ? newId("q") : null; if (vote) t.polls.push({ id: poll, title: `${p.title}, or something else?`, type: "PLACES", day: p.day, status: "OPEN", closesAt: endOf(soon(7)), expired: false, autoAddWinner: true, createdBy: "Zainab Musa", closedAt: null, voted: 0, winningOptionId: null, options: [toOption({ label: p.title, priceFrom: p.perPerson })] }); return plan({ id: newId("p"), day: p.day, time: p.time, title: p.title, category: p.category, unitPrice: p.perPerson, perPerson: true, status: vote ? "IN_POLL" : "HELD", pollId: poll, bookedSpots: p.booking.state === "BOOKED" ? 1 : 0, imported: true }); });
    t.import = { fromTitle: SOLO.find((s) => s.id === b.itineraryId)?.title ?? null, plans: t.plans.length, canUndo: true }; add(t); return { tripId: id, imported: t.plans.length, skippedOutsideDates: [] };
  }),
};
begin();
/** Fixed addresses, so a trip made a minute ago answers too, wherever this list has been copied to. */
export default { ...GENERAL, ...JOIN, ...Object.fromEntries(Object.entries(ON_TRIP).map(([key, run]) => { const [method, rest] = key.split(" "); return [`${method} /group-trips/:trip${rest}`, tracked(method, (ctx) => run(found(trips.get(ctx.params.trip)), ctx))]; })) };
