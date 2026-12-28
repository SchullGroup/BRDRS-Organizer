import { useLocation, useNavigate } from "react-router-dom";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { VENDOR_LOGIN_URL, VENDOR_SIGNUP_URL } from "@/config/env";
import { SignInDoors } from "@/kit/SignIn";

/**
 * Where partners pick what they're signing in to. Organizers go on to this
 * app's login page; vendors leave for the vendor app's.
 */
export const ChooseAccountPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const hrefs = {
    business: VENDOR_LOGIN_URL,
    trips: "/login",
    events: "/login?as=events",
  };

  return (
    <SignInDoors
      first="trips"
      hrefs={hrefs}
      joinHref={VENDOR_SIGNUP_URL}
      teamHref="https://admin.brdrs.app"
      onPick={(door) => {
        if (door === "business") return false;
        // Keeps where they were headed and any email the login page should fill.
        navigate(hrefs[door], {
          state: location.state as AuthLocationState | null,
          viewTransition: true,
        });
        return true;
      }}
    />
  );
};
