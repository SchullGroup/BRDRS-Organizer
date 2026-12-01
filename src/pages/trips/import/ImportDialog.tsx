import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CloudOff, Download, Map as MapIcon, X } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { formatDateRange, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/services/api/client";
import type { ImportSource } from "@/services/itinerary";
import { useTrips } from "@/stores/trips-context";
import { importPath } from "./import-path";

const TABS = [
  { value: "mine", label: "My itineraries" },
  { value: "link", label: "Paste a share link" },
] as const;
type Tab = (typeof TABS)[number]["value"];

const STATUS_TONE: Record<ImportSource["status"], BadgeTone> = {
  Upcoming: "info",
  Ongoing: "info",
  Draft: "neutral",
  Past: "neutral",
};

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Picks the solo itinerary to turn into a group trip. */
export const ImportDialog = ({ open, onOpenChange }: ImportDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<Download className="size-5" />}
    title="Import a solo itinerary"
    description="Turn a trip you planned for yourself into a group trip."
    className="max-w-150"
  >
    {/* Mounted only while open, so the list is fresh each time. */}
    <ImportPicker onCancel={() => onOpenChange(false)} />
  </Dialog>
);

const ImportPicker = ({ onCancel }: { onCancel: () => void }) => {
  const { importSources } = useTrips();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("mine");
  const [sources, setSources] = useState<ImportSource[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");

  useEffect(() => {
    let current = true;
    importSources().then(
      (loaded) => {
        if (!current) return;
        setSources(loaded);
        // Start on the one most likely wanted: the first still to come.
        setPicked(
          (loaded.find((s) => s.status !== "Past") ?? loaded[0])?.id ?? null,
        );
      },
      (failure: unknown) =>
        current &&
        setLoadError(
          errorMessage(failure, "We couldn't load your itineraries."),
        ),
    );
    return () => {
      current = false;
    };
  }, [importSources, attempt]);

  const source = sources?.find((s) => s.id === picked);

  const next = () => {
    if (tab === "mine") {
      if (picked) navigate(importPath({ itineraryId: picked }));
      return;
    }
    const shared = link.trim();
    if (shared.length < 8) {
      setLinkError("Paste the whole link someone shared with you");
      return;
    }
    navigate(importPath({ shareLink: shared }));
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        next();
      }}
      className="mt-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          label="Import from"
          options={TABS}
          value={tab}
          onChange={setTab}
        />
        {tab === "mine" && sources && (
          <p className="text-sm text-slate-500">
            {plural(sources.length, "itinerary", "itineraries")}
          </p>
        )}
      </div>

      {tab === "mine" ? (
        <SourceList
          sources={sources}
          error={loadError}
          picked={picked}
          onPick={setPicked}
          onRetry={() => {
            setLoadError("");
            setAttempt((n) => n + 1);
          }}
          onUseLink={() => setTab("link")}
        />
      ) : (
        <Field
          label="Share link"
          hint="Plans, times and places come over. Prices and bookings stay with whoever shared it."
          error={linkError}
        >
          {(control) => (
            <input
              {...control}
              autoFocus
              placeholder="Paste the link here"
              autoComplete="off"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setLinkError("");
              }}
              className={inputClass}
            />
          )}
        </Field>
      )}

      {tab === "mine" && source && <WhatComesOver source={source} />}

      <p className="text-xs text-slate-500">
        Your solo itinerary stays as it is. We make a copy for the group.
      </p>

      <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={tab === "mine" && !source}>
          Continue with this itinerary
        </Button>
      </div>
    </form>
  );
};

const SourceList = ({
  sources,
  error,
  picked,
  onPick,
  onRetry,
  onUseLink,
}: {
  sources: ImportSource[] | null;
  error: string;
  picked: string | null;
  onPick: (id: string) => void;
  onRetry: () => void;
  onUseLink: () => void;
}) => {
  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 px-4 py-8 text-center">
        <CloudOff aria-hidden className="size-5 text-slate-400" />
        <p className="text-sm text-slate-600">{error}</p>
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }
  if (!sources) {
    return (
      <p role="status" className="py-10 text-center text-sm text-slate-500">
        Loading your itineraries…
      </p>
    );
  }
  if (!sources.length) {
    return (
      <div className="rounded-xl border border-slate-200 px-4 py-8 text-center">
        <p className="font-semibold text-slate-900">No solo itineraries yet</p>
        <p className="mt-1 text-sm text-slate-500">
          Plan one in the BRDRS app, or{" "}
          <button
            type="button"
            onClick={onUseLink}
            className="cursor-pointer font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            paste a share link
          </button>
          .
        </p>
      </div>
    );
  }
  return (
    <fieldset className="flex max-h-80 flex-col gap-3 overflow-y-auto">
      <legend className="sr-only">Your itineraries</legend>
      {sources.map((source) => {
        const checked = source.id === picked;
        const when = source.startDate
          ? [
              source.destination,
              formatDateRange(source.startDate, source.endDate),
              source.days && plural(source.days, "day"),
            ]
          : ["No dates yet"];
        const booked = source.allUsed
          ? "all used"
          : source.booked
            ? `${source.booked} booked`
            : "nothing booked";
        return (
          <label
            key={source.id}
            className={cn(
              "flex cursor-pointer items-center gap-4 rounded-xl border p-3.5 transition-colors",
              checked
                ? "border-blue-500 bg-blue-50/60"
                : "border-slate-200 hover:border-slate-300",
            )}
          >
            <input
              type="radio"
              name="itinerary"
              value={source.id}
              checked={checked}
              onChange={() => onPick(source.id)}
              className="size-4.5 shrink-0 cursor-pointer accent-blue-500"
            />
            <span
              aria-hidden
              className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-500"
            >
              <MapIcon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">
                {source.title}
              </span>
              <span className="block truncate text-sm text-slate-600">
                {when.filter(Boolean).join(" · ")}
              </span>
              <span className="block text-xs text-slate-500">
                {plural(source.plans, "plan")} · {booked}
              </span>
            </span>
            <Badge tone={STATUS_TONE[source.status]} className="self-start">
              {source.status}
            </Badge>
          </label>
        );
      })}
    </fieldset>
  );
};

const WhatComesOver = ({ source }: { source: ImportSource }) => {
  const rows = [
    {
      comes: true,
      title: "Days, plans, times and places",
      detail: source.days
        ? `Your ${plural(source.days, "day")} and ${plural(source.plans, "plan")}, in the same order`
        : `Your ${plural(source.plans, "plan")}, in the same order`,
    },
    {
      comes: true,
      title: "Your bookings",
      detail: source.booked
        ? "Booked for you. You can add spots for the group later"
        : "Nothing is booked yet",
    },
    {
      comes: false,
      title: "Private notes and receipts",
      detail: "They stay on your solo itinerary, only you see them",
    },
  ];
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <p className="mb-2.5 text-xs font-medium uppercase tracking-wide text-slate-500">
        What comes over
      </p>
      <ul className="flex flex-col gap-2">
        {rows.map((row) => (
          <li key={row.title} className="flex items-start gap-2.5">
            <span
              className={cn(
                "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                row.comes
                  ? "bg-green-50 text-green-600"
                  : "bg-slate-200 text-slate-500",
              )}
            >
              {row.comes ? (
                <Check className="size-3" strokeWidth={2.5} />
              ) : (
                <X className="size-3" strokeWidth={2.5} />
              )}
              <span className="sr-only">
                {row.comes ? "Comes over" : "Stays behind"}
              </span>
            </span>
            <span className="min-w-0 text-sm">
              <span className="block text-slate-900">{row.title}</span>
              <span className="block text-xs text-slate-500">{row.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
