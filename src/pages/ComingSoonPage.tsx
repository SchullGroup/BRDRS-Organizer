import { useParams } from "react-router-dom";
import { Hammer } from "lucide-react";
import { SECTION_LABELS } from "@/config/navigation";

/** Placeholder for pages in the sidebar that haven't been built yet. */
export const ComingSoonPage = ({ title }: { title?: string }) => {
  const { section } = useParams();
  const label = title ?? SECTION_LABELS[section ?? ""] ?? "This page";
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
        <Hammer className="size-5" />
      </span>
      <h1 className="text-lg font-semibold text-slate-900">{label}</h1>
      <p className="max-w-sm text-sm text-slate-500">
        This part of the organizer isn't built yet.
      </p>
    </div>
  );
};
