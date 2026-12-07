import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, Store, Users, type LucideIcon } from "lucide-react";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { Button } from "@/components/ui/Button";
import { VENDOR_LOGIN_URL, VENDOR_SIGNUP_URL } from "@/config/env";
import { cn } from "@/lib/utils";
import { PartnerAuthLayout } from "./PartnerAuthLayout";

type AccountType = "vendor" | "organizer";

interface AccountOption {
  type: AccountType;
  title: string;
  description: string;
  tags: string[];
  icon: LucideIcon;
  iconClass: string;
}

const OPTIONS: AccountOption[] = [
  {
    type: "vendor",
    title: "Vendor",
    description: "Hotels, restaurants, events and experiences selling on BRDRS",
    tags: ["Bookings", "Payouts", "Listings"],
    icon: Store,
    iconClass: "bg-orange-50 text-orange-500",
  },
  {
    type: "organizer",
    title: "Group Trip Admin",
    description:
      "Run group trips, collect contributions and manage members and rooms",
    tags: ["Members", "Wallets", "Rooms"],
    icon: Users,
    iconClass: "bg-violet-50 text-violet-600",
  },
];

/**
 * Where partners pick which workspace to sign in to. Organizers go on to
 * this app's login page; vendors leave for the vendor app's.
 */
export const ChooseAccountPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  // This is the organizer app, so that's the likelier pick.
  const [selected, setSelected] = useState<AccountType>("organizer");
  const choice = OPTIONS.find((option) => option.type === selected)!;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (selected === "vendor") {
      window.location.assign(VENDOR_LOGIN_URL);
      return;
    }
    // Keeps where they were headed and any email the login page should fill.
    navigate("/login", {
      state: location.state as AuthLocationState | null,
    });
  };

  return (
    <PartnerAuthLayout>
      <p className="text-sm font-semibold text-blue-600">Welcome back</p>
      <h1
        id="choose-account-title"
        className="mt-2 text-3xl font-bold tracking-tight text-slate-900"
      >
        How are you signing in?
      </h1>
      <p className="mt-2 text-slate-500">
        Pick your account type so we take you to the right workspace.
      </p>

      <form className="mt-8" onSubmit={handleSubmit}>
        <fieldset aria-labelledby="choose-account-title" className="space-y-4">
          {OPTIONS.map((option) => (
            <AccountCard
              key={option.type}
              option={option}
              checked={option.type === selected}
              onSelect={() => setSelected(option.type)}
            />
          ))}
        </fieldset>

        <Button type="submit" className="mt-8 h-12 w-full text-base">
          Continue as {choice.title}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        Signing in to the main BRDRS console?
        <br />
        <a
          href="https://admin.brdrs.app"
          className="rounded font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Super admins use admin.brdrs.app
        </a>
      </p>

      <div className="mt-8 flex flex-col gap-4 border-t border-slate-200 pt-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-slate-900">New to BRDRS?</p>
          <p className="mt-1 text-sm text-slate-500">
            List your business or start hosting group trips.
          </p>
        </div>
        <a
          href={VENDOR_SIGNUP_URL}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Become a partner
        </a>
      </div>
    </PartnerAuthLayout>
  );
};

/** A radio button drawn as a card; the input itself is visually hidden. */
const AccountCard = ({
  option,
  checked,
  onSelect,
}: {
  option: AccountOption;
  checked: boolean;
  onSelect: () => void;
}) => {
  const Icon = option.icon;
  return (
    <label
      className={cn(
        "relative flex cursor-pointer gap-4 rounded-2xl border p-5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-blue-500 has-focus-visible:ring-offset-2 sm:p-6",
        checked
          ? "border-blue-500 bg-blue-50/40 ring-1 ring-blue-500"
          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/60",
      )}
    >
      <input
        type="radio"
        name="account-type"
        value={option.type}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      <span
        aria-hidden
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-xl",
          option.iconClass,
        )}
      >
        <Icon className="size-6" />
      </span>
      <span className="min-w-0 flex-1 pr-6">
        <span className="block text-lg font-semibold text-slate-900">
          {option.title}
        </span>
        <span className="mt-1 block text-sm text-slate-500">
          {option.description}
        </span>
        <span className="mt-3 flex flex-wrap gap-1.5">
          {option.tags.map((tag) => (
            <span
              key={tag}
              className={cn(
                "rounded-md px-2 py-0.5 text-xs font-medium",
                checked
                  ? "bg-white text-blue-600"
                  : "bg-slate-100 text-slate-600",
              )}
            >
              {tag}
            </span>
          ))}
        </span>
      </span>
      <span
        aria-hidden
        className={cn(
          "absolute top-5 right-5 flex size-6 items-center justify-center rounded-full border-2 transition-colors",
          checked
            ? "border-blue-500 bg-blue-500 text-white"
            : "border-slate-300",
        )}
      >
        {checked && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </label>
  );
};
