import { Fragment, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { ChevronLeft, Menu, Search } from "lucide-react";
import { initials } from "@/components/format";
import type { RouteHandle } from "@/routes/route-handle";
import { cn } from "@/lib/utils";
import { useAuth } from "@/stores/auth-context";
import type { TripBasics } from "@/types/trip";
import { useEvents } from "@/features/events/store";
import { ThemeButton } from "@/kit/ThemeButton";
import { NotificationsMenu } from "./NotificationsMenu";

interface TopbarProps {
  handle: RouteHandle | undefined;
  trip: TripBasics | undefined;
  section: string | undefined;
  onOpenMenu: () => void;
}

export const Topbar = ({ handle, trip, section, onOpenMenu }: TopbarProps) => {
  // The trail names the event, which can arrive after the page does.
  useEvents();
  const crumbs = handle?.crumbs(trip, section) ?? [];
  const name = useAuth().user?.name ?? "";
  return (
    <header className="flex items-center gap-3 py-4 sm:py-5">
      <button
        type="button"
        onClick={onOpenMenu}
        className="o-icon -ml-2 lg:hidden"
      >
        <Menu aria-hidden />
        <span className="sr-only">Open menu</span>
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-(--soft)">
          {crumbs.map((crumb, index) => (
            <Fragment key={`${crumb.label}-${index}`}>
              {index > 0 && (
                <li aria-hidden className="text-(--faint) max-sm:hidden">
                  /
                </li>
              )}
              {/* On a phone there's only room for the way back. */}
              <li
                className={cn(
                  "truncate",
                  crumbs.length > 1 &&
                    index !== crumbs.length - 2 &&
                    "max-sm:hidden",
                )}
              >
                {crumb.to ? (
                  <Link
                    to={crumb.to}
                    className="inline-block max-w-full truncate align-middle leading-11 rounded-md hover:text-(--text) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink)"
                  >
                    {index === crumbs.length - 2 && (
                      <ChevronLeft
                        aria-hidden
                        className="-ml-1 inline size-5 align-[-5px] sm:hidden"
                      />
                    )}
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-(--text)">
                    {crumb.label}
                  </span>
                )}
              </li>
            </Fragment>
          ))}
        </ol>
      </nav>

      {handle && (
        <SearchBox
          key={handle.search.placeholder}
          handle={handle}
          trip={trip}
        />
      )}

      <ThemeButton />
      <NotificationsMenu />
      <span
        aria-label={name}
        role="img"
        className="k-avatar size-10 text-[14px]"
      >
        {initials(name)}
      </span>
    </header>
  );
};

/**
 * On the page it searches, typing filters live through `?q=`. Anywhere else,
 * Enter goes to that page with the query.
 */
const SearchBox = ({
  handle,
  trip,
}: {
  handle: RouteHandle;
  trip: TripBasics | undefined;
}) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const target = handle.search.path(trip);
  const live = pathname === target;
  const [draft, setDraft] = useState("");
  const value = live ? (params.get("q") ?? "") : draft;

  const onChange = (next: string) => {
    if (!live) return setDraft(next);
    setParams(
      (current) => {
        if (next) current.set("q", next);
        else current.delete("q");
        return current;
      },
      { replace: true },
    );
  };

  return (
    <form
      role="search"
      className="hidden w-full max-w-80 md:block"
      onSubmit={(e) => {
        e.preventDefault();
        if (!live && draft.trim()) {
          navigate(`${target}?q=${encodeURIComponent(draft.trim())}`);
          setDraft("");
        }
      }}
    >
      <div className="k-find max-w-none">
        <Search aria-hidden />
        <input
          type="search"
          aria-label={handle.search.placeholder.replace("…", "")}
          placeholder={handle.search.placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </form>
  );
};
