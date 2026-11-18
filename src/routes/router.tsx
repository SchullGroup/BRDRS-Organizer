import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { ComingSoonPage } from "@/pages/ComingSoonPage";
import { NotFound } from "@/pages/NotFoundPage";
import { ItineraryPage } from "@/pages/trip/ItineraryPage";
import { MembersPage } from "@/pages/trip/MembersPage";
import { TripLayout } from "@/pages/trip/TripLayout";
import { TripOverviewPage } from "@/pages/trip/TripOverviewPage";
import { CreateTripPage } from "@/pages/trips/CreateTripPage";
import { MyTripsPage } from "@/pages/trips/MyTripsPage";
import { handles } from "./route-handle";

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <Navigate to="/trips" replace /> },
      { path: "/trips", element: <MyTripsPage />, handle: handles.myTrips },
      {
        path: "/trips/new",
        element: <CreateTripPage />,
        handle: handles.newTrip,
      },
      {
        path: "/trips/:tripId",
        element: <TripLayout />,
        children: [
          {
            index: true,
            element: <TripOverviewPage />,
            handle: handles.overview,
          },
          {
            path: "members",
            element: <MembersPage />,
            handle: handles.members,
          },
          {
            path: "itinerary",
            element: <ItineraryPage />,
            handle: handles.itinerary,
          },
          {
            path: ":section",
            element: <ComingSoonPage />,
            handle: handles.section,
          },
        ],
      },
      {
        path: "/help",
        element: <ComingSoonPage title="Help Centre" />,
        handle: handles.plain,
      },
    ],
  },
  { path: "*", element: <NotFound /> },
]);

export const AppRouter = () => <RouterProvider router={router} />;
