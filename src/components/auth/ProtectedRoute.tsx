import { Navigate, Outlet, useLocation, type Location } from "react-router-dom";
import { useAuth } from "@/stores/auth-context";

export interface AuthLocationState {
  /** The page someone was sent to log in from. */
  from?: Location;
  /** A message for the login page, like "Password changed". */
  notice?: string;
}

/** Pages for signed-in organizers; anyone else goes to the login page. */
export const ProtectedRoute = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    const state: AuthLocationState = { from: location };
    return <Navigate to="/login" replace state={state} />;
  }
  return <Outlet />;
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
    return <Navigate to={from ?? "/trips"} replace />;
  }
  return <Outlet />;
};
