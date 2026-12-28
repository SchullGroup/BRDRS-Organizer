import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileText, Image, Lock, Plus } from "lucide-react";
import { Chip, Field } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SectionCard } from "@/components/ui/SectionCard";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { useAction } from "@/hooks/useAction";
import {
  docLabel,
  docStatus,
  FILE_LABELS,
  isProtected,
  cantAskReason,
  docRequestMessage,
  lastAsked,
  pluralDoc,
  requirementProgress,
  ALWAYS_PROTECTED,
  SUGGESTED_REQUIREMENTS,
  VISIBILITY,
  ownerLabel,
  type RequirementProgress,
} from "@/lib/documents";
import {
  firstName,
  formatShortDate,
  listNames,
  plain,
  plural,
  startOfToday,
} from "@/components/format";
import { requirementSchema } from "@/lib/schemas/logistics";
import { Empty } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { useTrips } from "@/stores/trips-context";
import type {
  DocSettings,
  DocVisibility,
  FileType,
  Trip,
  TripDocument,
} from "@/types/trip";
import { useTripOutlet } from "../trip-outlet";
import { ChecklistTab } from "./ChecklistTab";
import { DocumentDialog } from "./DocumentDialog";
import { RequestDocsDialog } from "./RequestDocsDialog";
import { TemplateDialog } from "./TemplateDialog";
import { UploadDialog } from "./UploadDialog";

const TABS = [
  { value: "documents", label: "Documents" },
  { value: "checklist", label: "Checklist" },
] as const;
type Tab = (typeof TABS)[number]["value"];

export const DocsPage = () => {
  const trip = useTripOutlet();
  const [params, setParams] = useSearchParams();
  const tab: Tab =
    params.get("tab") === "checklist" ? "checklist" : "documents";
  const [uploadOpen, setUploadOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);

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
    <div className="k-page">
      <PageHeader
        title="Docs & checklist"
        description={
          tab === "documents"
            ? "Tickets, passports and bookings, and who can see each one."
            : "What the group needs, and who’s bringing it."
        }
        actions={
          tab === "documents" ? (
            <>
              <Button onClick={() => setUploadOpen(true)}>Upload a file</Button>
              <Button variant="outline" onClick={() => setRequestOpen(true)}>
                Ask for documents
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setTemplateOpen(true)}>
              Start from a ready-made list
            </Button>
          )
        }
      />

      <UnderlineTabs
        label="Docs & checklist"
        idBase="docs"
        options={TABS}
        value={tab}
        onChange={setTab}
      />

      <div
        role="tabpanel"
        id="docs-panel"
        aria-labelledby={`docs-tab-${tab}`}
        className="grid grid-cols-1 gap-5"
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
      <TemplateDialog
        trip={trip}
        open={templateOpen}
        onOpenChange={setTemplateOpen}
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
  const docs = trip.documents.filter(
    (d) =>
      !query ||
      d.name.toLowerCase().includes(query) ||
      d.uploadedBy?.toLowerCase().includes(query) ||
      d.ownerName?.toLowerCase().includes(query),
  );
  const requirements = requirementProgress(trip);

  const people = requirements.some((r) => r.total > 0);

  return (
    <>
      <div
        className={
          people
            ? "grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]"
            : undefined
        }
      >
        {trip.documents.length ? (
          <DocumentTable trip={trip} docs={docs} query={rawQuery} />
        ) : (
          <NoDocuments trip={trip} onUpload={onUpload} onRequest={onRequest} />
        )}
        {people && (
          <SectionCard flush title="From everyone">
            <ul className="o-list border-t border-(--line)">
              {requirements.map((progress) => (
                <RequirementRow
                  key={progress.docType}
                  trip={trip}
                  progress={progress}
                />
              ))}
            </ul>
          </SectionCard>
        )}
      </div>
      <DocSettingsCard trip={trip} />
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
    <section className="k-card">
      <Empty
        title="No documents yet"
        actions={
          <>
            <Button onClick={onUpload}>Upload a file</Button>
            {required.length > 0 && (
              <Button variant="outline" onClick={onRequest}>
                {required.length === 1
                  ? `Ask for ${pluralDoc(docLabel(required[0])).toLowerCase()}`
                  : "Ask for documents"}
              </Button>
            )}
          </>
        }
      >
        Keep tickets and booking confirmations here, or ask people for their
        passports. You choose who sees each file.
      </Empty>
    </section>
  );
};

/** What everyone has to send, and who sees what. */
const DocSettingsCard = ({ trip }: { trip: Trip }) => {
  const { updateDocSettings } = useTrips();
  const { error, run } = useAction();
  const { docSettings } = trip;
  const update = async (patch: Partial<DocSettings>) => {
    const done = await run(
      () => updateDocSettings(trip, patch),
      "We couldn’t save that. Try again.",
    );
    if (done) toast("Saved");
  };
  const options = [
    ...SUGGESTED_REQUIREMENTS,
    ...docSettings.required.filter((r) => !SUGGESTED_REQUIREMENTS.includes(r)),
  ];
  const toggle = (docType: string) =>
    void update({
      required: docSettings.required.includes(docType)
        ? docSettings.required.filter((r) => r !== docType)
        : [...docSettings.required, docType],
    });
  // Passports and visas are always sensitive; the trip can add its own.
  const canBeSensitive = docSettings.required.filter(
    (t) => !ALWAYS_PROTECTED.includes(t),
  );
  const toggleSensitive = (docType: string) =>
    void update({
      sensitive: docSettings.sensitive.includes(docType)
        ? docSettings.sensitive.filter((t) => t !== docType)
        : [...docSettings.sensitive, docType],
    });

  return (
    <SectionCard title="How documents work on this trip">
      <FormAlert message={error} />
      <div className="grid items-start gap-x-12 gap-y-7 md:grid-cols-2">
        <Field
          group
          label="What does everyone need to send you?"
          hint="You’ll see who hasn’t yet, and can ask them."
        >
          {() => (
            <div className="flex flex-wrap items-start gap-2">
              {options.map((docType) => (
                <Chip
                  key={docType}
                  selected={docSettings.required.includes(docType)}
                  onClick={() => toggle(docType)}
                >
                  {docLabel(docType)}
                </Chip>
              ))}
              <AddRequirement
                required={docSettings.required}
                onAdd={(docType) =>
                  void update({ required: [...docSettings.required, docType] })
                }
              />
            </div>
          )}
        </Field>
        <Field label="Who sees new files?">
          {(control) => (
            <Select
              {...control}
              value={docSettings.defaultVisibility}
              onChange={(e) =>
                void update({
                  defaultVisibility: e.target.value as DocVisibility,
                })
              }
            >
              <option value="everyone">Everyone on the trip</option>
              <option value="organizers">Organisers only</option>
            </Select>
          )}
        </Field>
        {canBeSensitive.length > 0 && (
          <Field
            group
            label="Keep any of these to organisers only?"
            hint="Whoever uploads them. Passports and visas always are."
          >
            {() => (
              <div className="flex flex-wrap gap-2">
                {canBeSensitive.map((docType) => (
                  <Chip
                    key={docType}
                    selected={docSettings.sensitive.includes(docType)}
                    onClick={() => toggleSensitive(docType)}
                  >
                    {docLabel(docType)}
                  </Chip>
                ))}
              </div>
            )}
          </Field>
        )}
        <ToggleRow
          label="People can upload their own"
          description="Passports, tickets and anything else for the trip"
          checked={docSettings.membersCanUpload}
          onChange={(membersCanUpload) => void update({ membersCanUpload })}
        />
      </div>
    </SectionCard>
  );
};

const AddRequirement = ({
  required,
  onAdd,
}: {
  required: string[];
  onAdd: (docType: string) => void;
}) => {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  if (!adding) {
    return (
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="k-pill inline-flex items-center gap-1.5"
      >
        <Plus aria-hidden className="size-4" />
        Something else
      </button>
    );
  }

  const submit = () => {
    const result = requirementSchema(required).safeParse(name);
    if (!result.success) return setError(result.error.issues[0].message);
    onAdd(result.data);
    setName("");
    setError("");
    setAdding(false);
  };

  return (
    <div className="grid grid-cols-1 gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          autoFocus
          aria-label="What everyone needs to send"
          aria-invalid={error ? true : undefined}
          placeholder="Travel insurance"
          value={name}
          maxLength={30}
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
          className="o-input small w-48"
        />
        <Button size="sm" onClick={submit}>
          Add
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="o-err">
          {error}
        </p>
      )}
    </div>
  );
};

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
  const { error, run } = useAction();
  // The id stays set while the dialog animates closed, so its title holds.
  const [openId, setOpenId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const openDoc = trip.documents.find((d) => d.id === openId);

  return (
    <SectionCard flush title="Files">
      {error && (
        <div className="px-6 pb-4">
          <FormAlert message={error} />
        </div>
      )}
      {docs.length ? (
        <div className="k-scroll border-t border-(--line)">
          <table className="k-table stack">
            <thead>
              <tr>
                <th scope="col">File</th>
                <th scope="col">Who can see it</th>
                <th scope="col">Added</th>
                <th scope="col">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {docs.map((doc) => {
                const locked = isProtected(trip, doc.docType);
                const name = plain(doc.name);
                return (
                  <tr key={doc.id}>
                    {/* Takes the width that's left, so long names truncate. */}
                    <td className="min-[721px]:w-full min-[721px]:max-w-0">
                      <div className="flex items-center gap-3.5">
                        <FileIcon type={doc.fileType} />
                        <span className="min-w-0 flex-1">
                          <b className="block truncate">{name}</b>
                          <small className="block truncate">
                            From {ownerLabel(doc)}
                          </small>
                          {docStatus(trip, doc) === "reported" && (
                            <Badge tone="danger" className="mt-2">
                              Someone reported this
                            </Badge>
                          )}
                        </span>
                      </div>
                    </td>
                    <td data-label="Who can see it">
                      {locked ? (
                        <span
                          title={`${pluralDoc(docLabel(doc.docType))} are for organisers only`}
                          className="flex items-center gap-2 whitespace-nowrap text-(--soft)"
                        >
                          <Lock aria-hidden className="size-4" />
                          Organisers only
                        </span>
                      ) : (
                        <Select
                          aria-label={`Who can see ${name}`}
                          value={doc.visibleTo}
                          onChange={async (e) => {
                            const visibleTo = e.target.value as DocVisibility;
                            const done = await run(
                              () => setDocVisibility(trip.id, doc, visibleTo),
                              `We couldn’t change who sees ${name}. Try again.`,
                            );
                            if (done)
                              toast(
                                visibleTo === "everyone"
                                  ? "Everyone on the trip can see it"
                                  : "Only organisers can see it",
                              );
                          }}
                          className="small w-40"
                        >
                          {VISIBILITY.map((v) => (
                            <option key={v.value} value={v.value}>
                              {v.value === "everyone"
                                ? "Everyone"
                                : "Organisers only"}
                            </option>
                          ))}
                        </Select>
                      )}
                    </td>
                    <td
                      data-label="Added"
                      className="whitespace-nowrap text-(--soft)"
                    >
                      {formatShortDate(doc.addedAt)}
                    </td>
                    <td className="end">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setOpenId(doc.id);
                          setDialogOpen(true);
                        }}
                      >
                        {doc.reported ? "Check it" : "View"}
                        <span className="sr-only"> {name}</span>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title={`Nothing matches “${query}”`}>
          Try a file or a person’s name.
        </Empty>
      )}

      <DocumentDialog
        trip={trip}
        doc={openDoc}
        open={dialogOpen && !!openDoc}
        onOpenChange={setDialogOpen}
      />
    </SectionCard>
  );
};

const FileIcon = ({ type }: { type: FileType }) => {
  const Glyph = type === "img" ? Image : FileText;
  return (
    <span
      aria-label={FILE_LABELS[type].name}
      role="img"
      className="flex size-11 shrink-0 items-center justify-center rounded-(--r-sm) bg-(--tint) text-(--ink)"
    >
      <Glyph aria-hidden className="size-5" />
    </span>
  );
};

/** One thing everyone has to send: how far along it is, and who to ask. */
const RequirementRow = ({
  trip,
  progress,
}: {
  trip: Trip;
  progress: RequirementProgress;
}) => {
  const { requestDocuments } = useTrips();
  const { pending, error, run } = useAction();
  const { docType, label, uploaded, missing, canAsk, total } = progress;
  const today = startOfToday().getTime();
  const askedToday = canAsk.filter((m) => {
    const at = lastAsked(trip, docType, m.id);
    return at && new Date(at).getTime() >= today;
  });
  const toAsk = canAsk.filter((m) => !askedToday.includes(m));
  // People who can't be asked, grouped by why: "Tolu hasn't joined".
  const stuck = missing.filter((m) => !m.isYou && cantAskReason(m));
  const youToo = missing.some((m) => m.isYou);
  const names = (people: { name: string }[]) =>
    listNames(people.map((m) => firstName(m.name)));

  const ask = async () => {
    const done = await run(
      () =>
        requestDocuments(trip, {
          docTypes: [docType],
          memberIds: toAsk.map((m) => m.id),
          channels: ["push"],
          message: docRequestMessage(false),
          repeatEveryDays: null,
        }),
      "We couldn’t ask them. Try again.",
    );
    if (done)
      toast(
        toAsk.length === 1
          ? `We’ve asked ${firstName(toAsk[0].name)}`
          : `We’ve asked ${plural(toAsk.length, "person", "people")}`,
      );
  };

  return (
    <li className="px-6 py-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[17px] font-bold tracking-[-0.02em]">
          {pluralDoc(label)}
        </h3>
        <span className="shrink-0 font-semibold tabular-nums">
          {uploaded.length} of {total}
        </span>
      </div>
      <ProgressBar
        value={total ? uploaded.length / total : 0}
        tone="green"
        label={`${pluralDoc(label)} sent`}
        className="mt-3"
      />
      <div className="mt-3 grid gap-1 text-[15px] text-(--soft)">
        {!missing.length && <p>Everyone has sent theirs.</p>}
        {toAsk.length > 0 && <p>Waiting on {names(toAsk)}.</p>}
        {askedToday.length > 0 && <p>You asked {names(askedToday)} today.</p>}
        {stuck.length > 0 && (
          <p>You can ask {names(stuck)} once they’ve joined and said yes.</p>
        )}
        {youToo && <p>You still need to add yours.</p>}
      </div>
      {toAsk.length > 0 && (
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          isLoading={pending}
          onClick={() => void ask()}
        >
          {toAsk.length === 1
            ? `Ask ${firstName(toAsk[0].name)}`
            : `Ask all ${toAsk.length}`}
        </Button>
      )}
      {error && (
        <div className="mt-3">
          <FormAlert message={error} />
        </div>
      )}
    </li>
  );
};
