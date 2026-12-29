import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRouteInfo } from "@/routes/route-handle";
import { useTrips } from "@/stores/trips-context";
import { Toasts } from "@/kit/kit";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import "../portal.css";

/** Tailwind's `lg`: from here up the sidebar sits beside the page. */
const DESKTOP_QUERY = "(min-width: 1024px)";

export const AppLayout = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const { handle, tripId, section } = useRouteInfo();
  const { getTripBasics, currentTrip } = useTrips();
  const { pathname } = useLocation();
  // A trip page shows that trip; elsewhere the sidebar keeps the last one.
  const trip = tripId ? getTripBasics(tripId) : currentTrip;

  // Following a link in the drawer closes it.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  // Widening to desktop would leave the drawer's focus trap behind.
  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const onChange = (e: MediaQueryListEvent) =>
      e.matches && setMenuOpen(false);
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, []);

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-(--canvas)">
      <a
        href="#page"
        className="sr-only z-50 rounded-full bg-(--text) font-semibold text-(--canvas) focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-5 focus:py-3"
      >
        Skip to the page
      </a>
      <Sidebar trip={trip} className="hidden lg:flex" />

      <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/66 data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out lg:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 flex max-w-[85vw] shadow-xl focus:outline-none data-[state=open]:animate-nav-drawer-in data-[state=closed]:animate-nav-drawer-out motion-reduce:animate-none lg:hidden"
          >
            <DialogPrimitive.Title className="sr-only">
              Navigation
            </DialogPrimitive.Title>
            <Sidebar
              trip={trip}
              headerAction={
                <DialogPrimitive.Close className="o-icon">
                  <X aria-hidden />
                  <span className="sr-only">Close menu</span>
                </DialogPrimitive.Close>
              }
            />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div className="k-canvas flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:border-l lg:border-(--line)">
        <div className="relative flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-360 px-4 sm:px-6 lg:px-9">
            <Topbar
              handle={handle}
              trip={trip}
              section={section}
              onOpenMenu={() => setMenuOpen(true)}
            />
            <main id="page" tabIndex={-1} className="py-6 outline-none sm:py-7">
              <Outlet />
            </main>
          </div>
        </div>
      </div>
      <Toasts />
    </div>
  );
};
