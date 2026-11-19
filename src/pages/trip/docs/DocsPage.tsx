import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileText, Plus, SearchX } from "lucide-react";
import { Chip, Field } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SectionCard } from "@/components/ui/SectionCard";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import {
  docStatus,
  lastAsked,
  pluralDoc,
  requirementProgress,
  SUGGESTED_REQUIREMENTS,
  VISIBILITY,
  type DocStatus,
} from "@/lib/documents";
import {
  firstName,
  formatShortDate,
  plural,
  shortName,
  startOfToday,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { DocVisibility, Trip, TripDocument } from "@/types/trip";
import { useTripOutlet } from "../trip-outlet";
import { ChecklistTab } from "./ChecklistTab";
import { DocumentDialog } from "./DocumentDialog";
import { RequestDocsDialog } from "./RequestDocsDialog";
import { UploadDialog } from "./UploadDialog";

const TABS = [
  { value: "documents", label: "Documents" },
  { value: "checklist", label: "Checklist" },
] as const;
type Tab = (typeof TABS)[number]["value"];

const STATUS: Record<DocStatus, { label: string; tone: BadgeTone }> = {
  ok: { label: "OK", tone: "success" },
  encrypted: { label: "Encrypted", tone: "violet" },
  reported: { label: "Reported", tone: "danger" },
};

export const DocsPage = () => {
  const trip = useTripOutlet();
  const [params, setParams] = useSearchParams();
  const tab: Tab =
    params.get("tab") === "checklist" ? "checklist" : "documents";
  const [uploadOpen, setUploadOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);

  const setTab = (next: Tab) =>
    setParams(
      (current) => {
        if (next === "documents") current.delete("tab");
        else current.set("tab", next);
        return current;
      },
      { replace: true },
    );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Docs & checklist"
        description="Shared documents with access control, and the trip packing list"
        actions={
          tab === "documents" && (
            <>
              <Button variant="outline" onClick={() => setRequestOpen(true)}>
                Request documents
              </Button>
              <Button onClick={() => setUploadOpen(true)}>Upload</Button>
            </>
          )
        }
      />

      <UnderlineTabs
        label="Docs & checklist"
        idBase="docs"
        options={TABS}
        value={tab}
        onChange={setTab}
        className="-mt-2"
      />

      <div
        role="tabpanel"
        id="docs-panel"
        aria-labelledby={`docs-tab-${tab}`}
        className="flex flex-col gap-5"
      >
        {tab === "documents" ? (
          <Documents
            trip={trip}
            onUpload={() => setUploadOpen(true)}
            onRequest={() => setRequestOpen(true)}
          />
        ) : (
          <ChecklistTab trip={trip} />
        )}
      </div>

      <UploadDialog
        trip={trip}
        open={uploadOpen}
        onOpenChange={setUploadOpen}
      />
      <RequestDocsDialog
        trip={trip}
        open={requestOpen}
        onOpenChange={setRequestOpen}
      />
    </div>
  );
};

const Documents = ({
  trip,
  onUpload,
  onRequest,
}: {
  trip: Trip;
  onUpload: () => void;
  onRequest: () => void;
}) => {
  const [params] = useSearchParams();
  const rawQuery = (params.get("q") ?? "").trim();
  const query = rawQuery.toLowerCase();
  const uploader = (doc: TripDocument) =>
    trip.members.find((m) => m.id === doc.uploadedBy);
  const docs = [...trip.documents]
    .filter(
      (d) =>
        !query ||
        d.name.toLowerCase().includes(query) ||
        uploader(d)?.name.toLowerCase().includes(query),
    )
    .sort((a, b) => a.addedAt.localeCompare(b.addedAt));

  if (!trip.documents.length) {
    return (
      <>
        <DocSettingsBar trip={trip} />
        <NoDocuments trip={trip} onUpload={onUpload} onRequest={onRequest} />
      </>
    );
  }

  return (
    <>
      <DocSettingsBar trip={trip} />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_18.75rem]">
        <DocumentTable trip={trip} docs={docs} query={rawQuery} />
        <div className="flex flex-col gap-5">
          {trip.docSettings.required.length ? (
            trip.docSettings.required.map((requirement) => (
              <RequirementCard
                key={requirement}
                trip={trip}
                requirement={requirement}
              />
            ))
          ) : (
            <SectionCard title="Nothing required yet">
              <p className="text-sm text-slate-500">
                Pick documents everyone going must upload, like passports.
                You'll see who's missing them here.
              </p>
            </SectionCard>
          )}
        </div>
      </div>
    </>
  );
};

const NoDocuments = ({
  trip,
  onUpload,
  onRequest,
}: {
  trip: Trip;
  onUpload: () => void;
  onRequest: () => void;
}) => {
  const { required } = trip.docSettings;
  return (
    <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-20 text-center sm:py-28">
      <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
        <FileText className="size-5" />
      </span>
      <h2 className="mt-4 font-semibold text-slate-900">No documents yet</h2>
      <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
        Upload booking confirmations and tickets, or ask members for passports.
        You decide who can see each file.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button onClick={onUpload}>Upload</Button>
        {required.length > 0 && (
          <Button variant="outline" onClick={onRequest}>
            {required.length === 1
              ? `Request ${pluralDoc(required[0]).toLowerCase()}`
              : "Request documents"}
          </Button>
        )}
      </div>
    </section>
  );
};

const DocSettingsBar = ({ trip }: { trip: Trip }) => {
  const { updateDocSettings } = useTrips();
  const { docSettings } = trip;
  const options = [
    ...SUGGESTED_REQUIREMENTS,
    ...docSettings.required.filter((r) => !SUGGESTED_REQUIREMENTS.includes(r)),
  ];
  const toggle = (requirement: string) =>
    updateDocSettings(trip.id, {
      required: docSettings.required.includes(requirement)
        ? docSettings.required.filter((r) => r !== requirement)
        : [...docSettings.required, requirement],
    });

  return (
    <section
      aria-label="Document settings"
      className="grid items-center gap-x-8 gap-y-4 rounded-xl border border-slate-200 p-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)_auto]"
    >
      <ToggleRow
        label="Members can upload"
        description="Their own passports and tickets"
        checked={docSettings.membersCanUpload}
        onChange={(membersCanUpload) =>
          updateDocSettings(trip.id, { membersCanUpload })
        }
      />
      <Field label="New uploads are visible to">
        {(control) => (
          <Select
            {...control}
            value={docSettings.defaultVisibility}
            onChange={(e) =>
              updateDocSettings(trip.id, {
                defaultVisibility: e.target.value as DocVisibility,
              })
            }
            className="h-10"
          >
            <option value="everyone">All members</option>
            <option value="organizers">Organizers only</option>
          </Select>
        )}
      </Field>
      <fieldset className="flex min-w-0 flex-col gap-1.5 md:col-span-2 xl:col-span-1">
        <legend className="mb-1.5 text-sm text-slate-700">
          Required from every member
        </legend>
        <div className="flex flex-wrap items-center gap-2">
          {options.map((requirement) => {
            const on = docSettings.required.includes(requirement);
            return (
              <Chip
                key={requirement}
                selected={on}
                onClick={() => toggle(requirement)}
              >
                {on && <span aria-hidden>✓ </span>}
                {requirement}
              </Chip>
            );
          })}
          <AddRequirement
            existing={options}
            onAdd={(name) => {
              const match = options.find(
                (o) => o.toLowerCase() === name.toLowerCase(),
              );
              if (match && docSettings.required.includes(match)) return;
              if (match) return toggle(match);
              updateDocSettings(trip.id, {
                required: [...docSettings.required, name],
              });
            }}
          />
        </div>
      </fieldset>
    </section>
  );
};

const AddRequirement = ({
  existing,
  onAdd,
}: {
  existing: string[];
  onAdd: (name: string) => void;
}) => {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  if (!adding) {
    return (
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm font-semibold text-blue-600 hover:bg-blue-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <Plus aria-hidden className="size-4" />
        Add
      </button>
    );
  }

  const submit = () => {
    const value = name.trim();
    if (!value) return setError("Name the document");
    if (value.length > 30) return setError("Keep it under 30 characters");
    onAdd(value);
    setName("");
    setError("");
    setAdding(false);
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          aria-label="Required document"
          aria-invalid={error ? true : undefined}
          placeholder="Travel insurance"
          list="requirement-suggestions"
          value={name}
          maxLength={40}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
            if (e.key === "Escape") setAdding(false);
          }}
          className="h-9 w-44 rounded-lg border border-slate-200 px-3 text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 aria-invalid:border-red-500"
        />
        <datalist id="requirement-suggestions">
          {existing.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <Button size="sm" onClick={submit}>
          Add
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
};

const headCell =
  "whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500";

const DocumentTable = ({
  trip,
  docs,
  query,
}: {
  trip: Trip;
  docs: TripDocument[];
  query: string;
}) => {
  const { setDocVisibility } = useTrips();
  // The id stays set while the dialog animates closed, so its title holds.
  const [openId, setOpenId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const openDoc = trip.documents.find((d) => d.id === openId);
  const name = (id: string) =>
    shortName(trip.members.find((m) => m.id === id)?.name ?? "Someone");

  return (
    <section
      aria-label="Documents"
      className="overflow-hidden rounded-xl border border-slate-200"
    >
      {docs.length ? (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-190">
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200">
                <th scope="col" className={headCell}>
                  Document
                </th>
                <th scope="col" className={headCell}>
                  Uploaded by
                </th>
                <th scope="col" className={headCell}>
                  Visible to
                </th>
                <th scope="col" className={headCell}>
                  Added
                </th>
                <th scope="col" className={headCell}>
                  Status
                </th>
                <th scope="col" className="w-20">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {docs.map((doc) => {
                const status = STATUS[docStatus(doc)];
                return (
                  <tr key={doc.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <FileBadge type={doc.fileType} />
                        <span className="min-w-0 truncate text-[15px] text-slate-900">
                          {doc.name}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[15px] text-slate-700">
                      {name(doc.uploadedBy)}
                    </td>
                    <td className="px-4 py-3">
                      <Select
                        aria-label={`Who can see ${doc.name}`}
                        value={doc.visibleTo}
                        disabled={!!doc.requirement}
                        title={
                          doc.requirement
                            ? `${pluralDoc(doc.requirement)} are for organizers only`
                            : undefined
                        }
                        onChange={(e) =>
                          setDocVisibility(
                            trip.id,
                            doc.id,
                            e.target.value as DocVisibility,
                          )
                        }
                        className="h-8 w-38 text-sm"
                      >
                        {VISIBILITY.map((v) => (
                          <option key={v.value} value={v.value}>
                            {v.label}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-700">
                      {formatShortDate(doc.addedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </td>
                    <td className="py-3 pr-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenId(doc.id);
                          setDialogOpen(true);
                        }}
                        className="cursor-pointer rounded text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        {doc.report ? "Review" : "View"}
                        <span className="sr-only"> {doc.name}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 py-14 text-center">
          <SearchX className="size-5 text-slate-400" />
          <p className="text-sm font-medium text-slate-900">
            No documents match “{query}”
          </p>
          <p className="text-sm text-slate-500">Try a file or a name.</p>
        </div>
      )}

      <DocumentDialog
        trip={trip}
        doc={openDoc}
        open={dialogOpen && !!openDoc}
        onOpenChange={setDialogOpen}
      />
    </section>
  );
};

export const FileBadge = ({ type }: { type: TripDocument["fileType"] }) => (
  <span
    aria-label={type === "pdf" ? "PDF" : "Image"}
    className="flex h-7 w-8 shrink-0 items-center justify-center rounded-md bg-pink-50 text-[10px] font-bold text-pink-700"
  >
    {type === "pdf" ? "PDF" : "IMG"}
  </span>
);

const RequirementCard = ({
  trip,
  requirement,
}: {
  trip: Trip;
  requirement: string;
}) => {
  const { requestDocuments } = useTrips();
  const progress = requirementProgress(trip, requirement);
  const today = startOfToday().getTime();
  const askedToday = progress.missing.filter((m) => {
    const at = lastAsked(trip, requirement, m.id);
    return at && new Date(at).getTime() >= today;
  });
  const toAsk = progress.missing.filter((m) => !askedToday.includes(m));
  const complete = progress.total > 0 && !progress.missing.length;
  const title = pluralDoc(requirement);

  return (
    <SectionCard
      title={title}
      action={
        <Badge tone={complete ? "success" : "warning"}>
          {progress.uploaded.length} of {progress.total}
        </Badge>
      }
    >
      {progress.total ? (
        <>
          <ProgressBar
            value={progress.uploaded.length / progress.total}
            tone="green"
            label={`${title} uploaded`}
            className="h-1.5"
          />
          <dl className="mt-4 flex flex-col gap-2.5 text-sm">
            {progress.uploaded.length > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="min-w-0 text-slate-500">
                  {progress.uploaded.map((m) => firstName(m.name)).join(", ")}
                </dt>
                <dd className="shrink-0 text-slate-900">Uploaded</dd>
              </div>
            )}
            {progress.missing.map((m) => (
              <div key={m.id} className="flex justify-between gap-3">
                <dt className="min-w-0 truncate text-slate-500">{m.name}</dt>
                <dd
                  className={cn(
                    "shrink-0",
                    askedToday.includes(m) ? "text-amber-700" : "text-red-600",
                  )}
                >
                  {askedToday.includes(m) ? "Asked today" : "Missing"}
                </dd>
              </div>
            ))}
          </dl>
          {progress.missing.length > 0 && (
            <Button
              variant="outline"
              className="mt-4 w-full"
              disabled={!toAsk.length}
              onClick={() =>
                requestDocuments(
                  trip.id,
                  toAsk.map((m) => ({ requirement, memberId: m.id })),
                )
              }
            >
              {!toAsk.length
                ? "Asked today"
                : toAsk.length === 1
                  ? `Ask ${firstName(toAsk[0].name)} to upload`
                  : `Ask ${plural(toAsk.length, "person", "people")} to upload`}
            </Button>
          )}
        </>
      ) : (
        <p className="text-sm text-slate-500">No one's going yet.</p>
      )}
      <p className="mt-4 text-xs text-slate-500">
        {title} are encrypted and only organizers can open them.
      </p>
    </SectionCard>
  );
};
