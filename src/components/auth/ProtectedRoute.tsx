import { Navigate, Outlet, useLocation, type Location } from "react-router-dom";
import { useAuth } from "@/stores/auth-context";
import { TripsProvider } from "@/stores/TripsProvider";

export interface AuthLocationState {
  /** The page someone was sent to log in from. */
  from?: Location;
  /** A message for the login page, like "Password changed". */
  notice?: string;
  /** Fills in the login page's email. */
  email?: string;
}

/** Pages for signed-in organizers; anyone else goes to the login page. */
export const ProtectedRoute = () => {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) {
    // Partners arriving at the front door first pick which workspace to sign
    // in to; a link to a specific page already says it's this one.
    if (location.pathname === "/") {
      return <Navigate to="/choose-account" replace />;
    }
    const state: AuthLocationState = { from: location };
    return <Navigate to="/login" replace state={state} />;
  }
  // Keyed, so nothing one organizer loaded is left for the next.
  return (
    <TripsProvider key={user.id} userId={user.id}>
      <Outlet />
    </TripsProvider>
  );
};

/**
 * Login and password pages. Once signed in, this sends organizers back to
 * the page they came from, or to their trips.
 */
export const GuestRoute = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (isAuthenticated) {
    const from = (location.state as AuthLocationState | null)?.from;
    const home =
      new URLSearchParams(location.search).get("as") === "events"
        ? "/events"
        : "/trips";
    return <Navigate to={from ?? home} replace />;
  }
  return <Outlet />;
};
