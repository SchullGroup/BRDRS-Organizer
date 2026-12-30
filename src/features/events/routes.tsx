import type { RouteObject } from "react-router-dom";
import { Loading } from "@/kit/kit";
import { handles } from "./crumbs";

const wait = <Loading>Getting your events</Loading>;
const page = (path: string, lazy: RouteObject["lazy"]): RouteObject => ({
  path,
  lazy,
  handle: handles.event,
});

/** Pages inside the signed-in frame. */
export const routes: RouteObject[] = [
  {
    path: "/events",
    handle: handles.list,
    hydrateFallbackElement: wait,
    lazy: async () => ({
      Component: (await import("./list/EventsList")).EventsList,
    }),
  },
  {
    path: "/events/new",
    handle: handles.create,
    hydrateFallbackElement: wait,
    lazy: async () => ({
      Component: (await import("./list/CreateEvent")).CreateEvent,
    }),
  },
  {
    path: "/events/:eventId",
    hydrateFallbackElement: wait,
    lazy: async () => ({ Component: (await import("./parts/Gate")).EventGate }),
    children: [
      {
        index: true,
        handle: handles.event,
        lazy: async () => ({
          Component: (await import("./home/EventHome")).EventHome,
        }),
      },
      page("details", async () => ({
        Component: (await import("./home/Details")).Details,
      })),
      page("tickets", async () => ({
        Component: (await import("./sell/Tickets")).Tickets,
      })),
      page("costumes", async () => ({
        Component: (await import("./sell/Costumes")).Costumes,
      })),
      page("merch", async () => ({
        Component: (await import("./sell/Merch")).Merch,
      })),
      page("marketing", async () => ({
        Component: (await import("./marketing/MarketingPage")).MarketingPage,
      })),
      page("attendees", async () => ({
        Component: (await import("./people/Attendees")).Attendees,
      })),
      page("orders", async () => ({
        Component: (await import("./people/Orders")).Orders,
      })),
      page("announcements", async () => ({
        Component: (await import("./people/Announcements")).Announcements,
      })),
      page("networking", async () => ({
        Component: (await import("./people/NetworkingPage")).NetworkingPage,
      })),
      page("programme", async () => ({
        Component: (await import("./programme/Programme")).Programme,
      })),
      page("lineup", async () => ({
        Component: (await import("./programme/Lineup")).Lineup,
      })),
      page("stands", async () => ({
        Component: (await import("./programme/Stands")).Stands,
      })),
      page("map", async () => ({
        Component: (await import("./programme/VenueMap")).VenueMap,
      })),
      page("check-in", async () => ({
        Component: (await import("./door/CheckIn")).CheckIn,
      })),
      page("badges", async () => ({
        Component: (await import("./door/Badges")).Badges,
      })),
      page("survey", async () => ({
        Component: (await import("./people/SurveyPage")).SurveyPage,
      })),
      page("sales", async () => ({
        Component: (await import("./money/Sales")).Sales,
      })),
      page("payouts", async () => ({
        Component: (await import("./money/Payouts")).Payouts,
      })),
      page("summary", async () => ({
        Component: (await import("./money/Summary")).Summary,
      })),
      page("team", async () => ({
        Component: (await import("./home/Team")).Team,
      })),
    ],
  },
];

/** Full-screen pages: the page builder, the door scanner and the badge sheet. */
export const bareRoutes: RouteObject[] = [
  {
    path: "/events/:eventId",
    hydrateFallbackElement: wait,
    lazy: async () => ({ Component: (await import("./parts/Gate")).BareGate }),
    children: [
      {
        path: "page",
        lazy: async () => ({
          Component: (await import("./builder/PageBuilder")).PageBuilder,
        }),
      },
      {
        path: "badges/print",
        lazy: async () => ({
          Component: (await import("./door/BadgeSheet")).BadgeSheet,
        }),
      },
    ],
  },
];

/** Door staff and people who sell open these from a link, without an account. TODO(backend): the link's token decides who gets in. */
export const publicRoutes: RouteObject[] = [
  {
    path: "/events/:eventId",
    hydrateFallbackElement: wait,
    lazy: async () => ({ Component: (await import("./parts/Gate")).BareGate }),
    children: [
      {
        path: "scan",
        lazy: async () => ({
          Component: (await import("./door/Scanner")).Scanner,
        }),
      },
      {
        path: "door",
        lazy: async () => ({
          Component: (await import("./door/DoorInvite")).DoorInvite,
        }),
      },
      {
        path: "pin",
        lazy: async () => ({
          Component: (await import("./door/PinPage")).PinPage,
        }),
      },
      {
        path: "sell",
        lazy: async () => ({
          Component: (await import("./marketing/SellPage")).SellPage,
        }),
      },
    ],
  },
];
