import type { ReactNode } from "react";
import { ChevronLeft, CreditCard, Users } from "lucide-react";
import { Link, type LinkProps } from "react-router-dom";
import logo from "@/assets/logo.png";

/**
 * The frame of the partner sign-in pages, which vendors and organizers share:
 * the BRDRS pitch on the left (wide screens only) and the page on the right.
 */
export const PartnerAuthLayout = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-dvh bg-white lg:p-4">
    <BrandPanel />
    <div className="flex min-w-0 flex-1 flex-col px-5 py-8 sm:px-10 lg:px-16">
      <div className="mx-auto w-full max-w-130 lg:hidden">
        <Wordmark tone="blue" />
      </div>
      <main className="mx-auto flex w-full max-w-130 flex-1 flex-col justify-center py-10">
        {children}
      </main>
      <footer className="mx-auto w-full max-w-130 text-sm text-slate-500">
        Need help?{" "}
        <a
          href="mailto:partners@brdrs.app"
          className="rounded hover:text-slate-800 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          partners@brdrs.app
        </a>
      </footer>
    </div>
  </div>
);

/** The small link back a step, above a partner sign-in page's heading. */
export const BackLink = ({ children, ...props }: LinkProps) => (
  <Link
    {...props}
    className="flex w-fit items-center gap-1 rounded text-sm text-slate-600 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
  >
    <ChevronLeft aria-hidden className="size-4" />
    {children}
  </Link>
);

export const AuthHeading = ({
  title,
  subtitle,
  className,
}: {
  title: string;
  subtitle: string;
  className?: string;
}) => (
  <div className={className}>
    <h1 className="text-3xl font-bold tracking-tight text-slate-900">
      {title}
    </h1>
    <p className="mt-2 text-slate-500">{subtitle}</p>
  </div>
);

const Wordmark = ({ tone }: { tone: "white" | "blue" }) => (
  <div className="flex items-center gap-2.5">
    <span className="flex size-8 items-center justify-center rounded-lg bg-white shadow-xs">
      <img src={logo} alt="" className="size-6" />
    </span>
    <span
      className={
        tone === "white"
          ? "text-2xl font-bold tracking-tight text-white"
          : "text-2xl font-bold tracking-tight text-blue-600"
      }
    >
      BRDRS
    </span>
  </div>
);

const CATEGORIES = [
  { label: "Hotels", dot: "bg-amber-400" },
  { label: "Restaurants", dot: "bg-orange-400" },
  { label: "Events", dot: "bg-emerald-400" },
  { label: "Group trips", dot: "bg-sky-400" },
];

const BrandPanel = () => (
  <aside className="hidden w-[44%] max-w-160 shrink-0 flex-col rounded-3xl bg-linear-to-b from-blue-500 via-indigo-500 to-violet-600 p-10 text-white lg:flex xl:p-12">
    <Wordmark tone="white" />

    <div className="mt-20">
      <p className="text-base font-semibold text-white/80">Partner Hub</p>
      <p className="mt-3 text-4xl leading-tight font-bold tracking-tight text-balance xl:text-5xl">
        Sell, host and run trips on BRDRS.
      </p>
      <p className="mt-5 max-w-100 text-base leading-relaxed text-white/85">
        One home for vendors and group trip admins across Detty World, Mash Up
        World and BRDRS World.
      </p>
    </div>

    <PreviewCards />

    <ul className="mt-auto flex flex-wrap gap-2 pt-10">
      {CATEGORIES.map(({ label, dot }) => (
        <li
          key={label}
          className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold"
        >
          <span aria-hidden className={`size-2 rounded-full ${dot}`} />
          {label}
        </li>
      ))}
    </ul>
    <p className="mt-10 text-sm text-white/70">© 2026 BRDRS · Partners</p>
  </aside>
);

/** Bar heights for the payouts card, as a percentage of its chart. */
const PAYOUT_BARS = [30, 45, 38, 62, 50, 75, 100];
const AVATAR_COLORS = [
  "bg-blue-500",
  "bg-amber-400",
  "bg-violet-500",
  "bg-pink-500",
];

/** Illustrations of the product, not live figures; screen readers skip them. */
const PreviewCards = () => (
  <div aria-hidden className="relative mt-12 h-105 text-slate-900">
    <div className="absolute top-0 left-0 w-[62%] max-w-75 rounded-2xl bg-white p-5 shadow-lg">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
          <CreditCard className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-slate-500">Paid out this week</p>
          <p className="truncate text-xl font-bold">₦12,480,000</p>
        </div>
      </div>
      <div className="mt-3 flex h-14 items-end gap-2">
        {PAYOUT_BARS.map((height, i) => (
          <span
            key={i}
            style={{ height: `${height}%` }}
            className={
              i === PAYOUT_BARS.length - 1
                ? "flex-1 rounded-md bg-blue-500"
                : "flex-1 rounded-md bg-blue-100"
            }
          />
        ))}
      </div>
    </div>

    <div className="absolute top-40 right-0 w-[66%] max-w-80 rounded-2xl bg-white p-5 shadow-lg">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-blue-600">New booking</span>
        <span className="text-slate-400">now</span>
      </div>
      <p className="mt-1.5 truncate text-sm font-semibold">
        Eko Hotels &amp; Suites · Deluxe Twin
      </p>
      <p className="mt-1 truncate text-xs text-slate-500">
        Detty December Squad · 3 rooms · 10 nights
      </p>
      <div className="mt-2.5 flex items-center gap-2">
        <div className="flex -space-x-1.5">
          {AVATAR_COLORS.map((color) => (
            <span
              key={color}
              className={`size-5 rounded-full ring-2 ring-white ${color}`}
            />
          ))}
        </div>
        <span className="text-xs text-slate-600">+8 going</span>
      </div>
    </div>

    <div className="absolute top-75 left-0 w-[56%] max-w-68 rounded-2xl bg-white p-5 shadow-lg">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-violet-50 p-2 text-violet-600">
          <Users className="size-5" />
        </span>
        <div>
          <p className="text-sm text-slate-500">Group trips live</p>
          <p className="text-xl font-bold">1,236</p>
          <p className="mt-0.5 text-xs text-emerald-600">+18% this month</p>
        </div>
      </div>
    </div>
  </div>
);
