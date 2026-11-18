/**
 * Sample trips until the organizer API is wired up. Times are relative to
 * page load so "2h ago" and "+2 this week" stay meaningful.
 */
import type { Member, Trip } from "@/types/trip";

const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();
const daysAgo = (days: number) => hoursAgo(days * 24);

export const CURRENT_USER = {
  name: "Tolu Adebayo",
  email: "tolu.a@mail.com",
  title: "Trip organizer",
};

const you = (paid: number): Member => ({
  id: "mem_tolu",
  name: CURRENT_USER.name,
  email: CURRENT_USER.email,
  role: "organizer",
  rsvp: "going",
  paid,
  remindersSent: 0,
  invitedAt: daysAgo(30),
  lastActiveAt: hoursAgo(0),
  isYou: true,
});

const dettyDecember: Trip = {
  id: "detty-december-squad",
  name: "Detty December Squad",
  destination: "Lagos",
  startDate: "2026-12-18",
  endDate: "2026-12-28",
  rsvpDeadline: "2026-11-30",
  status: "collecting",
  note: "10 nights of Detty December. Stay at Eko Hotels, beach day, Afrobeat Night and NYE.",
  budgetPerPerson: 200_000,
  maxGroupSize: 12,
  approvalThreshold: 50_000,
  currencies: ["NGN", "GHS", "GBP"],
  approveJoinRequests: true,
  coOrganizersEditMoney: false,
  trustedContacts: true,
  inviteCode: "dds-7f3k9q2m",
  inviteOpens: 14,
  bookings: { locked: 3, total: 5 },
  members: [
    you(206_000),
    {
      id: "mem_kwame",
      name: "Kwame Osei",
      payCurrency: "GHS",
      role: "co-organizer",
      rsvp: "going",
      paid: 210_000,
      remindersSent: 0,
      invitedAt: daysAgo(28),
      lastActiveAt: hoursAgo(2),
    },
    {
      id: "mem_yusuf",
      name: "Yusuf Bello",
      email: "yusuf.b@mail.com",
      role: "member",
      rsvp: "going",
      paid: 150_000,
      remindersSent: 0,
      invitedAt: daysAgo(28),
      lastActiveAt: hoursAgo(5),
    },
    {
      id: "mem_sarah",
      name: "Sarah Mensah",
      payCurrency: "GBP",
      role: "member",
      rsvp: "going",
      paid: 62_000,
      remindersSent: 2,
      invitedAt: daysAgo(25),
      lastActiveAt: daysAgo(3),
    },
    {
      id: "mem_amaka",
      name: "Amaka Eze",
      email: "amaka.e@mail.com",
      role: "member",
      rsvp: "maybe",
      paid: 0,
      remindersSent: 0,
      invitedAt: daysAgo(3),
      lastActiveAt: daysAgo(1),
    },
    {
      id: "mem_david",
      name: "David Kamau",
      phone: "+254 712 555 010",
      role: "invitee",
      rsvp: "pending",
      paid: 0,
      remindersSent: 0,
      invitedAt: daysAgo(2),
      lastActiveAt: null,
    },
  ],
  joinRequests: [
    {
      id: "req_chioma",
      name: "Chioma Eze",
      source: "Friend of Yusuf",
      requestedAt: hoursAgo(1),
    },
    {
      id: "req_femi",
      name: "Femi Lawal",
      source: "Opened invite link",
      requestedAt: hoursAgo(3),
    },
  ],
  readiness: [
    {
      id: "rsvps",
      label: "RSVPs confirmed",
      detail: "4 going · 1 maybe · 1 pending — closes Mon, Nov 30",
      state: "attention",
    },
    {
      id: "contributions",
      label: "Contributions paid",
      detail: "2 of 4 going members fully paid · Sarah is overdue",
      state: "blocked",
    },
    {
      id: "hotel",
      label: "Hotel reserved",
      detail: "Eko Hotels & Suites · 3 rooms held until Dec 2",
      state: "done",
    },
    {
      id: "rooms",
      label: "Rooms assigned",
      detail: "All going members have a room",
      state: "done",
    },
    {
      id: "documents",
      label: "Travel documents",
      detail: "3 of 4 passports uploaded",
      state: "attention",
    },
  ],
  paymentSchedule: [
    { id: "pay_1", dueDate: "2026-10-31", label: "Deposit", amount: 100_000 },
    {
      id: "pay_2",
      dueDate: "2026-12-01",
      label: "Second payment",
      amount: 50_000,
    },
    {
      id: "pay_3",
      dueDate: "2026-12-10",
      label: "Final payment",
      amount: 50_000,
    },
  ],
  actionItems: [
    {
      id: "poll-dinner",
      title: "Poll closes Dec 5",
      detail: "Day 2 dinner · 3 of 4 voted",
      tone: "info",
      to: "itinerary",
    },
    {
      id: "doc-reported",
      title: "Document reported",
      detail: "Screenshot_0931.png · by Amaka E.",
      tone: "danger",
      to: "docs",
    },
  ],
  activity: [
    {
      id: "act_1",
      actor: "Kwame O.",
      text: "paid ₦200,000 (GH₵)",
      at: hoursAgo(2),
    },
    {
      id: "act_2",
      actor: "Yusuf B.",
      text: "voted Jollof Paradise",
      at: hoursAgo(5),
    },
    { id: "act_3", actor: "You", text: "assigned 3 rooms", at: daysAgo(1) },
    {
      id: "act_4",
      actor: "Sarah M.",
      text: "split an airport ride",
      at: daysAgo(2),
    },
  ],
};

const trinidadCarnival: Trip = {
  id: "trinidad-carnival-2027",
  name: "Trinidad Carnival 2027",
  destination: "Caribbean",
  startDate: "2027-02-13",
  endDate: "2027-02-18",
  rsvpDeadline: null,
  status: "draft",
  note: "",
  budgetPerPerson: 0,
  maxGroupSize: 10,
  approvalThreshold: 0,
  currencies: ["NGN"],
  approveJoinRequests: true,
  coOrganizersEditMoney: false,
  trustedContacts: true,
  inviteCode: "tc27-p4x8w1zr",
  inviteOpens: 0,
  bookings: { locked: 0, total: 0 },
  members: [],
  joinRequests: [],
  readiness: [],
  paymentSchedule: [],
  actionItems: [],
  activity: [],
};

const accraMember = (id: string, name: string, days: number): Member => ({
  id,
  name,
  role: "member",
  rsvp: "going",
  paid: 128_000,
  remindersSent: 0,
  invitedAt: daysAgo(150),
  lastActiveAt: daysAgo(days),
});

const accraChale: Trip = {
  id: "accra-chale-weekend",
  name: "Accra Chale Weekend",
  destination: "Accra",
  startDate: "2026-08-07",
  endDate: "2026-08-10",
  rsvpDeadline: "2026-07-15",
  status: "settled",
  note: "",
  budgetPerPerson: 128_000,
  maxGroupSize: 6,
  approvalThreshold: 30_000,
  currencies: ["NGN", "GHS"],
  approveJoinRequests: true,
  coOrganizersEditMoney: false,
  trustedContacts: true,
  inviteCode: "acw-2m9d7h4s",
  inviteOpens: 9,
  bookings: { locked: 4, total: 4 },
  members: [
    you(128_000),
    accraMember("mem_acc_1", "Kwame Osei", 20),
    accraMember("mem_acc_2", "Efua Asante", 45),
    accraMember("mem_acc_3", "Yusuf Bello", 30),
    accraMember("mem_acc_4", "Ngozi Okafor", 60),
  ],
  joinRequests: [],
  readiness: [],
  paymentSchedule: [
    {
      id: "acc_pay_1",
      dueDate: "2026-07-01",
      label: "Full payment",
      amount: 128_000,
    },
  ],
  actionItems: [],
  activity: [],
};

export const MOCK_TRIPS: Trip[] = [dettyDecember, trinidadCarnival, accraChale];
