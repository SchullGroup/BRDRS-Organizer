import type { Screen } from "@/kit/Screens";

export const screens: Screen[] = [
  { group: "First time", name: "Welcome", path: "/welcome" },
  {
    group: "First time",
    name: "What are you planning",
    path: "/welcome?step=1",
  },
  { group: "First time", name: "How people pay", path: "/welcome?step=2" },
  { group: "First time", name: "Your name", path: "/welcome?step=3" },
  { group: "First time", name: "All set", path: "/welcome?step=4" },
  {
    group: "Collect money",
    name: "Money coming in",
    path: "/trips/carnival-old-girls/collect",
    note: "Press a column or a row to open one person.",
  },
  {
    group: "Collect money",
    name: "Late",
    path: "/trips/carnival-old-girls/collect?tab=late",
  },
  {
    group: "Collect money",
    name: "Bank payments",
    path: "/trips/carnival-old-girls/collect?tab=bank",
  },
  {
    group: "Collect money",
    name: "Payment plans",
    path: "/trips/carnival-old-girls/collect?tab=plans",
  },
  {
    group: "Collect money",
    name: "One person",
    path: "/trips/carnival-old-girls/collect?person=abena",
    note: "Change how they pay, or record cash.",
  },
  {
    group: "Collect money",
    name: "Bank sent it back",
    path: "/trips/carnival-old-girls/collect?person=joy",
  },
  {
    group: "Collect money",
    name: "Nobody has paid yet",
    path: "/trips/carnival-old-girls/collect?show=new",
  },
  {
    group: "Collect money",
    name: "Everyone has paid",
    path: "/trips/carnival-old-girls/collect?show=paid",
  },
  {
    group: "Collect money",
    name: "Trip is over",
    path: "/trips/accra-class-of-2004/collect",
  },
  {
    group: "Refund someone",
    name: "Who’s dropping out",
    path: "/trips/carnival-old-girls/refund",
  },
  {
    group: "Refund someone",
    name: "Work out a refund",
    path: "/trips/carnival-old-girls/refund/grace",
  },
  {
    group: "Refund someone",
    name: "Take someone off who hasn’t paid",
    path: "/trips/carnival-old-girls/refund/tolu",
  },
  {
    group: "Refund someone",
    name: "Sent",
    path: "/trips/carnival-old-girls/refund/grace?step=sent",
  },
  {
    group: "Refund someone",
    name: "Didn’t go through",
    path: "/trips/carnival-old-girls/refund/grace?step=stuck",
  },
  {
    group: "Refund someone",
    name: "Not allowed, co-organiser",
    path: "/trips/carnival-old-girls/refund?as=co",
  },
  {
    group: "Cancel a trip",
    name: "What everyone gets back",
    path: "/trips/carnival-old-girls/cancel",
  },
  {
    group: "Cancel a trip",
    name: "Cancelled, one refund stuck",
    path: "/trips/carnival-old-girls/cancel?show=cancelled",
  },
  {
    group: "Cancel a trip",
    name: "Nobody has paid yet",
    path: "/trips/lagos-with-the-lot/cancel",
  },
  {
    group: "Cancel a trip",
    name: "Not allowed, co-organiser",
    path: "/trips/carnival-old-girls/cancel?as=co",
  },
  {
    group: "Cancel a trip",
    name: "Already happened",
    path: "/trips/accra-class-of-2004/cancel",
  },
  {
    group: "Co-organisers",
    name: "Your co-organisers",
    path: "/trips/carnival-old-girls/team",
  },
  {
    group: "Co-organisers",
    name: "Waiting for an answer",
    path: "/trips/lagos-with-the-lot/team",
  },
  {
    group: "Co-organisers",
    name: "Nobody yet",
    path: "/trips/carnival-old-girls/team?show=alone",
  },
  {
    group: "Co-organisers",
    name: "Ask someone",
    path: "/trips/carnival-old-girls/team?open=ask",
  },
  {
    group: "Co-organisers",
    name: "What a co-organiser sees",
    path: "/trips/carnival-old-girls/team?as=co",
  },
  {
    group: "Copies and templates",
    name: "Copy a trip",
    path: "/trips/accra-class-of-2004/copy",
  },
  {
    group: "Copies and templates",
    name: "Copy is ready",
    path: "/trips/accra-class-of-2004/copy?show=made",
  },
  { group: "Copies and templates", name: "Templates", path: "/templates" },
  {
    group: "Copies and templates",
    name: "Templates, before your first trip",
    path: "/templates?show=empty",
  },
  {
    group: "Copies and templates",
    name: "One template",
    path: "/templates/carnival-crew",
  },
  {
    group: "Copies and templates",
    name: "Trip started from a template",
    path: "/templates/carnival-crew?show=made",
  },
  {
    group: "Copies and templates",
    name: "Template not found",
    path: "/templates/none",
  },
  {
    group: "Trip finished",
    name: "Final accounts, money left over",
    path: "/trips/accra-class-of-2004/finished",
  },
  {
    group: "Trip finished",
    name: "Final accounts, short",
    path: "/trips/accra-class-of-2004/finished?show=short",
  },
  {
    group: "Trip finished",
    name: "Money returned",
    path: "/trips/accra-class-of-2004/finished?show=returned",
  },
  {
    group: "Trip finished",
    name: "All wrapped up",
    path: "/trips/accra-class-of-2004/finished?show=thanked",
  },
  {
    group: "Trip finished",
    name: "Not over yet",
    path: "/trips/carnival-old-girls/finished",
  },
  {
    group: "Every trip page",
    name: "Loading",
    path: "/trips/carnival-old-girls/collect?show=loading",
  },
  {
    group: "Every trip page",
    name: "Trip not found",
    path: "/trips/none/collect",
  },
];
