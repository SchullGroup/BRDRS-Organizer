import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";
import { GuestRoute, ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppLayout } from "@/components/layout/AppLayout";
import { MEMBERS_PATH } from "@/config/navigation";
import { ChooseAccountPage } from "@/pages/auth/ChooseAccountPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { ResetPasswordPage } from "@/pages/auth/ResetPasswordPage";
import { VerifyEmailPage } from "@/pages/auth/VerifyEmailPage";
import { HelpPage } from "@/pages/HelpPage";
import { ComingSoonPage } from "@/pages/ComingSoonPage";
import { JoinTripPage } from "@/pages/join/JoinTripPage";
import { Broken } from "@/pages/BrokenPage";
import { Loading } from "@/kit/kit";
import { NotFound } from "@/pages/NotFoundPage";
import { DocsPage } from "@/pages/trip/docs/DocsPage";
import { EditDraftPage } from "@/pages/trip/EditDraftPage";
import { InviteStepPage } from "@/pages/trip/InviteStepPage";
import { ItineraryPage } from "@/pages/trip/ItineraryPage";
import { MembersPage } from "@/pages/trip/MembersPage";
import { MessagesPage } from "@/pages/trip/MessagesPage";
import { RoomsPage } from "@/pages/trip/rooms/RoomsPage";
import { SettlementPage } from "@/pages/trip/settlement/SettlementPage";
import { SettingsPage } from "@/pages/trip/SettingsPage";
import { SplitsPage } from "@/pages/trip/SplitsPage";
import { WalletPage } from "@/pages/trip/WalletPage";
import { TripLayout } from "@/pages/trip/TripLayout";
import { TripOverviewPage } from "@/pages/trip/TripOverviewPage";
import { CreateTripPage } from "@/pages/trips/CreateTripPage";
import { ImportPage } from "@/pages/trips/import/ImportPage";
import { IMPORT_PATH } from "@/pages/trips/import/import-path";
import { MembersTripsPage } from "@/pages/trips/MembersTripsPage";
import { MyTripsPage } from "@/pages/trips/MyTripsPage";
import {
  bareRoutes as eventsBare,
  publicRoutes as eventsPublic,
  routes as eventsRoutes,
} from "@/features/events/routes";
import { screens as eventsScreens } from "@/features/events/screens";
import {
  bareRoutes as groupsBare,
  routes as groupsRoutes,
} from "@/features/groups/routes";
import { screens as groupsScreens } from "@/features/groups/screens";
import { Screens } from "@/kit/Screens";
import { handles } from "./route-handle";

const router = createBrowserRouter([
  // A page that crashes, or whose code can't be fetched, lands here instead of on a raw error.
  {
    errorElement: <Broken />,
    hydrateFallbackElement: <Loading>Opening BRDRS</Loading>,
    children: [
      {
        element: <GuestRoute />,
        children: [
          { path: "/choose-account", element: <ChooseAccountPage /> },
          { path: "/login", element: <LoginPage /> },
          { path: "/forgot-password", element: <ForgotPasswordPage /> },
          { path: "/reset-password", element: <ResetPasswordPage /> },
          { path: "/verify-email", element: <VerifyEmailPage /> },
        ],
      },
      {
        element: <ProtectedRoute />,
        children: [
          {
            element: <AppLayout />,
            children: [
              ...groupsRoutes,
              ...eventsRoutes,
              ...(import.meta.env.DEV
                ? [
                    {
                      path: "/_screens",
                      element: (
                        <Screens
                          areas={[
                            { name: "Group trips", screens: groupsScreens },
                            { name: "Events", screens: eventsScreens },
                          ]}
                        />
                      ),
                    },
                  ]
                : []),
              { path: "/", element: <Navigate to="/trips" replace /> },
              {
                path: "/trips",
                element: <MyTripsPage />,
                handle: handles.myTrips,
              },
              {
                path: "/trips/new",
                element: <CreateTripPage />,
                handle: handles.newTrip,
              },
              {
                path: IMPORT_PATH,
                element: <ImportPage />,
                handle: handles.importTrip,
              },
              {
                path: MEMBERS_PATH,
                element: <MembersTripsPage />,
                handle: handles.membersTrips,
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
                    path: "edit",
                    element: <EditDraftPage />,
                    handle: handles.editDraft,
                  },
                  {
                    path: "invite",
                    element: <InviteStepPage />,
                    handle: handles.inviteStep,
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
                    path: "messages",
                    element: <MessagesPage />,
                    handle: handles.messages,
                  },
                  {
                    path: "wallet",
                    element: <WalletPage />,
                    handle: handles.wallet,
                  },
                  {
                    path: "splits",
                    element: <SplitsPage />,
                    handle: handles.splits,
                  },
                  {
                    path: "settlement",
                    element: <SettlementPage />,
                    handle: handles.settlement,
                  },
                  {
                    path: "rooms",
                    element: <RoomsPage />,
                    handle: handles.rooms,
                  },
                  {
                    path: "docs",
                    element: <DocsPage />,
                    handle: handles.docs,
                  },
                  {
                    path: "settings",
                    element: <SettingsPage />,
                    handle: handles.settings,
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
                element: <HelpPage />,
                handle: handles.plain,
              },
            ],
          },
        ],
      },
      { element: <ProtectedRoute />, children: [...eventsBare, ...groupsBare] },
      // Invite and door links work whether or not you're signed in.
      ...eventsPublic,
      { path: "/join/:code", element: <JoinTripPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export const AppRouter = () => <RouterProvider router={router} />;
