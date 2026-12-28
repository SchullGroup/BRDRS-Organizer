import type { RouteObject } from "react-router-dom";
import { Loading } from "@/kit/kit";
import { handles } from "./crumbs";

const wait = <Loading>One moment</Loading>;
const trip = (section: string, lazy: RouteObject["lazy"]): RouteObject => ({
  path: `/trips/:tripId/${section}`,
  handle: handles.trip,
  hydrateFallbackElement: wait,
  lazy,
});
const plain = (path: string, lazy: RouteObject["lazy"]): RouteObject => ({
  path,
  handle: handles.templates,
  hydrateFallbackElement: wait,
  lazy,
});

/** Pages inside the signed-in frame. */
export const routes: RouteObject[] = [
  trip("collect", async () => ({
    Component: (await import("./Collect")).Collect,
  })),
  trip("refund", async () => ({
    Component: (await import("./Refund")).RefundPick,
  })),
  trip("refund/:personId", async () => ({
    Component: (await import("./Refund")).Refund,
  })),
  trip("cancel", async () => ({
    Component: (await import("./CancelTrip")).CancelTrip,
  })),
  trip("team", async () => ({ Component: (await import("./Team")).Team })),
  trip("copy", async () => ({ Component: (await import("./Copy")).Copy })),
  trip("finished", async () => ({
    Component: (await import("./Finished")).Finished,
  })),
  plain("/templates", async () => ({
    Component: (await import("./Templates")).Templates,
  })),
  plain("/templates/:templateId", async () => ({
    Component: (await import("./Templates")).TemplateDetail,
  })),
];
/** Pages without the menu, such as a full-screen scanner. */
export const bareRoutes: RouteObject[] = [
  {
    path: "/welcome",
    hydrateFallbackElement: wait,
    lazy: async () => ({ Component: (await import("./Welcome")).Welcome }),
  },
];
