import { useEffect, useState } from "react";
import { ListPlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { plural } from "@/lib/format";
import { errorMessage } from "@/services/api/client";
import { checklistService, type TemplateResult } from "@/services/logistics";
import { useTrips } from "@/stores/trips-context";
import type { ChecklistTemplate, Trip } from "@/types/trip";

interface TemplateDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Adds a list from BRDRS to the trip's checklist. */
export const TemplateDialog = ({
  trip,
  open,
  onOpenChange,
}: TemplateDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<ListPlus className="size-5" />}
    title="Use a template"
    description="Adds a ready-made list to your checklist. Anything already on it is skipped."
  >
    {/* Mounted only while open, so it starts fresh each time. */}
    <TemplateList trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

function resultText({ added, skipped }: TemplateResult) {
  if (!added) return "Everything in it is already on your list.";
  const text = `Added ${plural(added, "item")} to your checklist.`;
  if (!skipped) return text;
  return `${text} ${skipped} ${skipped === 1 ? "was" : "were"} already on it.`;
}

const TemplateList = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { applyTemplate } = useTrips();
  const { pending, error, run } = useAction();
  const [templates, setTemplates] = useState<ChecklistTemplate[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  /** The one being added. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [result, setResult] = useState<TemplateResult | null>(null);

  useEffect(() => {
    let current = true;
    checklistService.templates().then(
      (list) => current && setTemplates(list),
      (failure: unknown) =>
        current &&
        setLoadError(
          errorMessage(failure, "We couldn't load the templates. Try again."),
        ),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  const apply = async (template: ChecklistTemplate) => {
    setChosen(template.id);
    await run(
      async () => setResult(await applyTemplate(trip.id, template.id)),
      `We couldn't add ${template.title}. Try again.`,
    );
  };

  if (result) {
    return (
      <div className="mt-5 flex flex-col gap-5">
        <p role="status" className="text-[15px] text-slate-700">
          {resultText(result)}
        </p>
        <div className="flex justify-end">
          <Button autoFocus onClick={onDone}>
            Done
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-5 flex flex-col gap-5">
      <FormAlert message={loadError || error} />
      {templates?.length ? (
        <ul className="flex flex-col divide-y divide-slate-200 rounded-xl border border-slate-200">
          {templates.map((template) => (
            <li key={template.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] text-slate-900">{template.title}</p>
                <p className="text-xs text-slate-500">
                  {[plural(template.items, "item"), template.description]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                isLoading={pending && chosen === template.id}
                onClick={() => void apply(template)}
              >
                Add<span className="sr-only"> {template.title}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-[15px] text-slate-700">
          {templates
            ? "There are no templates yet."
            : !loadError && "Loading the templates…"}
        </p>
      )}
      <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
        {loadError && (
          <Button
            variant="outline"
            onClick={() => {
              setLoadError("");
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        )}
        <Button variant="outline" disabled={pending} onClick={onDone}>
          Close
        </Button>
      </div>
    </div>
  );
};
