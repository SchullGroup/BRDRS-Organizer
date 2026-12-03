import { useState } from "react";
import { ExternalLink, FileText, Lock, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { outlineLinkClass } from "@/components/ui/link-styles";
import { useAction } from "@/hooks/useAction";
import {
  docLabel,
  FILE_LABELS,
  fileLink,
  isProtected,
  OTHER_DOC,
  pluralDoc,
  ownerLabel,
  uploaderName,
  VISIBILITY,
  webLink,
} from "@/lib/documents";
import { formatFileSize, formatShortDate, shortName } from "@/lib/format";
import { useTrips } from "@/stores/trips-context";
import type { Trip, TripDocument } from "@/types/trip";

interface DocumentDialogProps {
  trip: Trip;
  doc: TripDocument | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** A document's details; for a reported one, the report to review. */
export const DocumentDialog = ({
  trip,
  doc,
  open,
  onOpenChange,
}: DocumentDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<FileText className="size-5" />}
    title={doc?.name ?? "Document"}
    description={doc?.reported ? "Reported by a member" : undefined}
  >
    {doc && (
      <DocumentDetails
        key={doc.id}
        trip={trip}
        doc={doc}
        onDone={() => onOpenChange(false)}
      />
    )}
  </Dialog>
);

const DocumentDetails = ({
  trip,
  doc,
  onDone,
}: {
  trip: Trip;
  doc: TripDocument;
  onDone: () => void;
}) => {
  const { deleteDocument, dismissReport } = useTrips();
  const { pending, error, run } = useAction();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const link = fileLink(doc);

  const rows = [
    { label: "Whose", value: ownerLabel(doc) },
    ...(doc.ownerId
      ? []
      : [{ label: "Uploaded by", value: uploaderName(doc) }]),
    { label: "Added", value: formatShortDate(doc.addedAt) },
    ...(doc.docType === OTHER_DOC
      ? []
      : [{ label: "Type", value: docLabel(doc.docType) }]),
    {
      label: "File",
      value:
        doc.fileSize === null
          ? FILE_LABELS[doc.fileType].name
          : `${FILE_LABELS[doc.fileType].name} · ${formatFileSize(doc.fileSize)}`,
    },
    {
      label: "Visible to",
      value: VISIBILITY.find((v) => v.value === doc.visibleTo)?.label ?? "",
    },
  ];

  const remove = async () => {
    const done = await run(
      () => deleteDocument(trip.id, doc),
      "We couldn't remove the document. Try again.",
    );
    if (done) onDone();
  };

  const keep = async () => {
    const done = await run(
      () => dismissReport(trip.id, doc.id),
      "We couldn't clear the report. Try again.",
    );
    if (done) onDone();
  };

  return (
    <div className="mt-5 flex flex-col gap-5">
      <FormAlert message={error} />
      {doc.reported && (
        <div className="flex gap-3 rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-800">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div className="flex flex-col gap-1">
            <p>
              {doc.report?.by
                ? `${shortName(doc.report.by)} reported this document.`
                : "Someone on the trip reported this document."}{" "}
              Check it, then keep it or remove it.
            </p>
            {doc.report?.reason && (
              <p className="text-red-700">“{doc.report.reason}”</p>
            )}
          </div>
        </div>
      )}

      <dl className="flex flex-col gap-2.5 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
            <dt className="text-slate-500">{row.label}</dt>
            <dd className="text-right text-slate-900">{row.value}</dd>
          </div>
        ))}
      </dl>

      {isProtected(trip, doc.docType) && (
        <p className="flex items-center gap-2 rounded-lg bg-violet-50 px-3.5 py-2.5 text-sm text-violet-800">
          <Lock aria-hidden className="size-4 shrink-0" />
          {pluralDoc(docLabel(doc.docType))} are only shown to organizers.
        </p>
      )}

      {doc.isPrivate ? (
        <OpenPrivateFile trip={trip} doc={doc} />
      ) : link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className={outlineLinkClass}
        >
          <ExternalLink aria-hidden className="size-4" />
          Open file
          <span className="sr-only"> in a new tab</span>
        </a>
      ) : (
        <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          This file can't be opened: its link isn't a web address.
        </p>
      )}

      {confirmDelete ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
          <p className="mr-auto text-sm text-slate-700">
            {doc.isPrivate
              ? "Remove it for everyone? The file is deleted too."
              : "Remove it for everyone? Anyone who saved its link can still open the file."}
          </p>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setConfirmDelete(false)}
          >
            Keep it
          </Button>
          <Button
            variant="destructive"
            isLoading={pending}
            onClick={() => void remove()}
          >
            Remove document
          </Button>
        </div>
      ) : doc.reported ? (
        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => void keep()}
          >
            Keep and clear report
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => setConfirmDelete(true)}
          >
            Remove document
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
          <Button
            variant="ghost"
            className="mr-auto text-red-600 hover:bg-red-50"
            onClick={() => setConfirmDelete(true)}
          >
            Remove
          </Button>
          <Button onClick={onDone}>Done</Button>
        </div>
      )}
    </div>
  );
};

/**
 * A private file's link lasts about 5 minutes, so it's fetched on each click.
 * The tab opens first, while the click still counts, so it isn't blocked.
 */
const OpenPrivateFile = ({ trip, doc }: { trip: Trip; doc: TripDocument }) => {
  const { documentLink } = useTrips();
  const { pending, error, run } = useAction();
  /** Shown when the browser wouldn't open a tab, to click instead. */
  const [blocked, setBlocked] = useState<string | null>(null);

  const open = async () => {
    setBlocked(null);
    const tab = window.open("", "_blank");
    // The file mustn't be able to reach back into this page.
    if (tab) tab.opener = null;
    const link: { url: string | null } = { url: null };
    const done = await run(async () => {
      link.url = webLink(await documentLink(trip.id, doc.id));
      if (!link.url) throw new Error("No link");
    }, "We couldn't open the file. Try again.");
    const url = link.url;
    if (!done || !url) {
      tab?.close();
      return;
    }
    if (tab) tab.location.replace(url);
    else setBlocked(url);
  };

  return (
    <div className="flex flex-col gap-2">
      <FormAlert message={error} />
      {blocked ? (
        <a
          href={blocked}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setBlocked(null)}
          className={outlineLinkClass}
        >
          <ExternalLink aria-hidden className="size-4" />
          Your browser stopped the new tab. Open the file
        </a>
      ) : (
        <Button
          variant="outline"
          isLoading={pending}
          onClick={() => void open()}
        >
          <ExternalLink aria-hidden className="size-4" />
          Open file
          <span className="sr-only"> in a new tab</span>
        </Button>
      )}
      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <Lock aria-hidden className="size-3.5 shrink-0" />
        Private file: only people who can see this document can open it.
      </p>
    </div>
  );
};
