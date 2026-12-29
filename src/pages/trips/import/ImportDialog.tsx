import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, X } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { formatDateRange, plural } from "@/components/format";
import { Empty, Loading, Notice } from "@/kit/kit";
import { errorMessage } from "@/services/api/client";
import type { ImportSource } from "@/services/itinerary";
import { useTrips } from "@/stores/trips-context";
import { importPath } from "./import-path";

const TABS = [
  { value: "mine", label: "My plans" },
  { value: "link", label: "Someone else’s" },
] as const;
type Tab = (typeof TABS)[number]["value"];

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Picks the solo itinerary to turn into a group trip. */
export const ImportDialog = ({ open, onOpenChange }: ImportDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    title="Import a solo trip"
    description="Turn a trip you planned for yourself into one for the group. Your own copy stays as it is."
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
        setLoadError(errorMessage(failure, "We couldn’t load your plans.")),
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
      setLinkError("Paste the whole link they sent you");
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
      className="mt-6 flex flex-col gap-6"
    >
      <SegmentedTabs
        label="Whose plans?"
        options={TABS}
        value={tab}
        onChange={setTab}
      />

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
          label="The link they shared"
          hint="You’ll get their plans, times and places, but not their prices or bookings."
          error={linkError}
        >
          {(control) => (
            <input
              {...control}
              autoFocus
              placeholder="Paste it here"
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

      <div className="o-foot">
        <Button type="submit" disabled={tab === "mine" && !source}>
          Use this one
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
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
      <Notice
        tone="bad"
        title={error}
        actions={
          <Button size="sm" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  }
  if (!sources) return <Loading>Finding your plans</Loading>;
  if (!sources.length) {
    return (
      <Empty
        title="No plans of your own yet"
        actions={
          <Button variant="outline" onClick={onUseLink}>
            Use someone else’s
          </Button>
        }
      >
        Plan a trip for yourself in the BRDRS app and it’ll show up here.
      </Empty>
    );
  }
  return (
    <fieldset className="relative min-w-0 grid max-h-88 gap-2.5 overflow-y-auto">
      <legend className="sr-only">Your plans</legend>
      {sources.map((source) => {
        const booked = source.allUsed
          ? "all used"
          : source.booked
            ? `${source.booked} booked`
            : "nothing booked";
        return (
          <label key={source.id} className="o-choice">
            <input
              type="radio"
              name="itinerary"
              value={source.id}
              checked={source.id === picked}
              onChange={() => onPick(source.id)}
              className="sr-only"
            />
            <span aria-hidden className="dot" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <b className="min-w-0 truncate font-semibold">{source.title}</b>
                <span className="shrink-0 text-[14px] text-(--soft)">
                  {source.status}
                </span>
              </span>
              <span className="block text-[15px] text-(--soft)">
                {source.startDate
                  ? formatDateRange(source.startDate, source.endDate)
                  : "No dates yet"}
              </span>
              <span className="block text-[15px] text-(--soft)">
                {plural(source.plans, "plan")}, {booked}
              </span>
            </span>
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
      text: source.days
        ? `${plural(source.days, "day")} and ${plural(source.plans, "plan")}, in the same order`
        : `${plural(source.plans, "plan")}, in the same order`,
    },
    {
      comes: true,
      text: source.booked
        ? "Your bookings. They’re just for you until you add more spots"
        : "Prices, so you can work out what each person pays",
    },
    { comes: false, text: "Your private notes and receipts stay with you" },
  ];
  return (
    <ul className="grid gap-2.5 text-[15px] text-(--soft)">
      {rows.map((row) => (
        <li key={row.text} className="flex items-start gap-2.5">
          {row.comes ? (
            <Check
              aria-hidden
              className="mt-0.5 size-4.5 shrink-0 text-(--good)"
            />
          ) : (
            <X aria-hidden className="mt-0.5 size-4.5 shrink-0" />
          )}
          <span className="min-w-0">{row.text}</span>
        </li>
      ))}
    </ul>
  );
};
