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
import { ComingSoonPage } from "@/pages/ComingSoonPage";
import { JoinTripPage } from "@/pages/join/JoinTripPage";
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
import { handles } from "./route-handle";

const router = createBrowserRouter([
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
          { path: "/", element: <Navigate to="/trips" replace /> },
          { path: "/trips", element: <MyTripsPage />, handle: handles.myTrips },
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
            element: <ComingSoonPage title="Help Centre" />,
            handle: handles.plain,
          },
        ],
      },
    ],
  },
  // Invite links work whether or not you're signed in.
  { path: "/join/:code", element: <JoinTripPage /> },
  { path: "*", element: <NotFound /> },
]);

export const AppRouter = () => <RouterProvider router={router} />;
