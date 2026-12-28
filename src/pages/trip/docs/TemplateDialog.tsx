import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { plain, plural } from "@/components/format";
import { errorMessage } from "@/services/api/client";
import { checklistService, type TemplateResult } from "@/services/logistics";
import { Loading } from "@/kit/kit";
import { toast } from "@/kit/toast";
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
    title="Start from a ready-made list"
    description="We’ll add it to your checklist and skip anything you already have."
  >
    {/* Mounted only while open, so it starts fresh each time. */}
    <TemplateList trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

function resultText({ added, skipped }: TemplateResult) {
  if (!added) return "You already had everything in it";
  const text = `${plural(added, "thing")} added`;
  return skipped ? `${text}. You already had the other ${skipped}.` : text;
}

const TemplateList = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { applyTemplate } = useTrips();
  const { pending, error, run } = useAction();
  const [templates, setTemplates] = useState<ChecklistTemplate[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  /** The one being added. */
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    checklistService.templates().then(
      (list) => current && setTemplates(list),
      (failure: unknown) =>
        current &&
        setLoadError(
          errorMessage(failure, "We couldn’t load the templates. Try again."),
        ),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  const apply = async (template: ChecklistTemplate) => {
    setChosen(template.id);
    await run(async () => {
      const result = await applyTemplate(trip.id, template.id);
      onDone();
      toast(resultText(result));
    }, `We couldn’t add ${template.title}. Try again.`);
  };

  return (
    <div className="mt-6 flex flex-col gap-6">
      <FormAlert message={loadError || error} />
      {templates?.length ? (
        <ul className="o-list rounded-(--r) bg-(--raise)">
          {templates.map((template) => (
            <li key={template.id} className="flex items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{template.title}</p>
                <p className="text-[15px] text-(--soft)">
                  {plural(template.items, "thing")}
                  {template.description && `. ${plain(template.description)}`}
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
      ) : templates ? (
        <p className="text-(--soft)">There aren’t any lists yet.</p>
      ) : (
        !loadError && <Loading>Getting the lists</Loading>
      )}
      <div className="o-foot">
        {loadError && (
          <Button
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
