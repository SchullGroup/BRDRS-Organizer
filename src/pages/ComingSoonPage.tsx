import { useParams } from "react-router-dom";
import { PageMessage } from "@/components/PageMessage";
import { Btn } from "@/kit/kit";
import { SECTION_LABELS } from "@/config/navigation";

/** Placeholder for pages in the sidebar that haven't been built yet. */
export const ComingSoonPage = ({ title }: { title?: string }) => {
  const { section } = useParams();
  const label = title ?? SECTION_LABELS[section ?? ""];
  return label ? (
    <PageMessage
      mood="asleep"
      title={`${label} isn’t ready yet`}
      text="We’re still working on this page. Everything else on your trips works as usual."
      action={<Btn to="/trips">Back to my trips</Btn>}
    />
  ) : (
    <PageMessage
      mood="lost"
      title="There’s nothing here"
      text="The address may be mistyped, or the page may have moved."
      action={<Btn to="/trips">Back to my trips</Btn>}
    />
  );
};
