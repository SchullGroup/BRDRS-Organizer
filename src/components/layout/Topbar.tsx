import { Fragment, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Bell, Menu, Search } from "lucide-react";
import { initials } from "@/lib/format";
import type { RouteHandle } from "@/routes/route-handle";
import { useAuth } from "@/stores/auth-context";
import type { TripBasics } from "@/types/trip";

interface TopbarProps {
  handle: RouteHandle | undefined;
  trip: TripBasics | undefined;
  section: string | undefined;
  onOpenMenu: () => void;
}

export const Topbar = ({ handle, trip, section, onOpenMenu }: TopbarProps) => {
  const crumbs = handle?.crumbs(trip, section) ?? [];
  const name = useAuth().user?.name ?? "";
  return (
    <header className="flex items-center gap-3 border-b border-slate-200 py-4 sm:py-5">
      <button
        type="button"
        onClick={onOpenMenu}
        className="-ml-2 shrink-0 cursor-pointer rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 lg:hidden"
      >
        <Menu className="size-5" />
        <span className="sr-only">Open menu</span>
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1.5 text-lg text-slate-900">
          {crumbs.map((crumb, index) => (
            <Fragment key={`${crumb.label}-${index}`}>
              {index > 0 && (
                <li aria-hidden className="text-slate-400">
                  /
                </li>
              )}
              <li className="truncate">
                {crumb.to ? (
                  <Link to={crumb.to} className="hover:text-blue-600">
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page">{crumb.label}</span>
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

      <button
        type="button"
        className="shrink-0 cursor-pointer rounded-lg p-2 text-slate-700 hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <Bell className="size-5" strokeWidth={1.75} />
        <span className="sr-only">Notifications</span>
      </button>
      <span aria-hidden className="hidden h-6 w-px bg-slate-200 sm:block" />
      <span
        aria-label={name}
        role="img"
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-violet-50 text-sm font-semibold text-violet-600"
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
      className="relative hidden w-full max-w-75 md:block"
      onSubmit={(e) => {
        e.preventDefault();
        if (!live && draft.trim()) {
          navigate(`${target}?q=${encodeURIComponent(draft.trim())}`);
          setDraft("");
        }
      }}
    >
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
      />
      <input
        type="search"
        aria-label={handle.search.placeholder.replace("…", "")}
        placeholder={handle.search.placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm placeholder:text-slate-400 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
      />
    </form>
  );
};
