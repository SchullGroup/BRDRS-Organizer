import { useState } from "react";
import { FileText, Lock, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { docStatus, pluralDoc, VISIBILITY } from "@/lib/documents";
import { formatShortDate, shortName } from "@/lib/format";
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
    description={doc?.report ? "Reported by a member" : undefined}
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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const name = (id: string) =>
    shortName(trip.members.find((m) => m.id === id)?.name ?? "Someone");
  const status = docStatus(doc);
  const size =
    doc.sizeKb >= 1024
      ? `${(doc.sizeKb / 1024).toFixed(1)} MB`
      : `${doc.sizeKb} KB`;

  const rows = [
    { label: "Uploaded by", value: name(doc.uploadedBy) },
    { label: "Added", value: formatShortDate(doc.addedAt) },
    {
      label: "File",
      value: `${doc.fileType === "pdf" ? "PDF" : "Image"} · ${size}`,
    },
    {
      label: "Visible to",
      value: VISIBILITY.find((v) => v.value === doc.visibleTo)?.label ?? "",
    },
  ];

  const remove = () => {
    deleteDocument(trip.id, doc.id);
    onDone();
  };

  return (
    <div className="mt-5 flex flex-col gap-5">
      {doc.report && (
        <div className="flex gap-3 rounded-lg bg-red-50 px-3.5 py-3 text-sm text-red-800">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            <span className="font-semibold">{name(doc.report.by)}:</span> “
            {doc.report.reason}”
          </p>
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

      {status === "encrypted" && doc.requirement && (
        <p className="flex items-center gap-2 rounded-lg bg-violet-50 px-3.5 py-2.5 text-sm text-violet-800">
          <Lock aria-hidden className="size-4 shrink-0" />
          {pluralDoc(doc.requirement)} are encrypted. Only organizers can open
          them.
        </p>
      )}

      {confirmDelete ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
          <p className="mr-auto text-sm text-slate-700">
            Remove it for everyone?
          </p>
          <Button variant="outline" onClick={() => setConfirmDelete(false)}>
            Keep it
          </Button>
          <Button variant="destructive" onClick={remove}>
            Remove document
          </Button>
        </div>
      ) : doc.report ? (
        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
          <Button
            variant="outline"
            onClick={() => {
              dismissReport(trip.id, doc.id);
              onDone();
            }}
          >
            Keep and clear report
          </Button>
          <Button variant="destructive" onClick={remove}>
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
