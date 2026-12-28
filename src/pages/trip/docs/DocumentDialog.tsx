import { useState } from "react";
import { ExternalLink, Lock } from "lucide-react";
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
  webLink,
} from "@/lib/documents";
import {
  formatFileSize,
  formatShortDate,
  plain,
  shortName,
} from "@/components/format";
import { Lines, Notice } from "@/kit/kit";
import { toast } from "@/kit/toast";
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
    title={doc ? plain(doc.name) : "Document"}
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
    { label: "From", value: ownerLabel(doc) },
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
          : `${FILE_LABELS[doc.fileType].name}, ${formatFileSize(doc.fileSize)}`,
    },
    {
      label: "Who can see it",
      value:
        doc.visibleTo === "everyone"
          ? "Everyone on the trip"
          : "Organisers only",
    },
  ];

  const remove = async () => {
    const done = await run(
      () => deleteDocument(trip.id, doc),
      "We couldn’t remove the document. Try again.",
    );
    if (!done) return;
    onDone();
    toast("Document removed");
  };

  const keep = async () => {
    const done = await run(
      () => dismissReport(trip.id, doc.id),
      "We couldn’t clear the report. Try again.",
    );
    if (!done) return;
    onDone();
    toast("Report cleared");
  };

  return (
    <div className="mt-6 flex flex-col gap-6">
      <FormAlert message={error} />
      {doc.reported && (
        <Notice
          tone="bad"
          title={
            doc.report?.by
              ? `${shortName(doc.report.by)} reported this`
              : "Someone on the trip reported this"
          }
        >
          {doc.report?.reason ? `“${doc.report.reason}”. ` : ""}Have a look,
          then keep it or remove it.
        </Notice>
      )}

      <Lines rows={rows} />

      {isProtected(trip, doc.docType) && (
        <p className="o-hint flex items-center gap-2">
          <Lock aria-hidden className="size-4 shrink-0" />
          {pluralDoc(docLabel(doc.docType))} are only ever shown to organisers.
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
          <ExternalLink aria-hidden />
          Open the file
          <span className="sr-only"> in a new tab</span>
        </a>
      ) : (
        <Notice tone="warn" title="This file won’t open">
          Its link isn’t a web address. Ask them to upload it again.
        </Notice>
      )}

      {confirmDelete ? (
        <Notice
          tone="bad"
          title="Remove it for everyone?"
          actions={
            <>
              <Button
                size="sm"
                variant="destructive"
                isLoading={pending}
                onClick={() => void remove()}
              >
                Remove it
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => setConfirmDelete(false)}
              >
                Keep it
              </Button>
            </>
          }
        >
          {doc.isPrivate
            ? "The file is deleted too."
            : "Anyone who saved its link can still open the file."}
        </Notice>
      ) : doc.reported ? (
        <div className="o-foot">
          <Button disabled={pending} onClick={() => void keep()}>
            Keep it
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => setConfirmDelete(true)}
          >
            Remove it
          </Button>
        </div>
      ) : (
        <div className="o-foot">
          <Button onClick={onDone}>Done</Button>
          <Button
            variant="ghost"
            className="apart text-(--bad)"
            onClick={() => setConfirmDelete(true)}
          >
            Remove
          </Button>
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
    }, "We couldn’t open the file. Try again.");
    const url = link.url;
    if (!done || !url) {
      tab?.close();
      return;
    }
    if (tab) tab.location.replace(url);
    else setBlocked(url);
  };

  return (
    <div className="flex flex-col items-start gap-2.5">
      <FormAlert message={error} />
      {blocked ? (
        <a
          href={blocked}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setBlocked(null)}
          className={outlineLinkClass}
        >
          <ExternalLink aria-hidden />
          Your browser blocked the tab. Open it here
        </a>
      ) : (
        <Button
          variant="outline"
          isLoading={pending}
          onClick={() => void open()}
        >
          <ExternalLink aria-hidden />
          Open the file
          <span className="sr-only"> in a new tab</span>
        </Button>
      )}
      <p className="o-hint">Only people who can see it here can open it.</p>
    </div>
  );
};
