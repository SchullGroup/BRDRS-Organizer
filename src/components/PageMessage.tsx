import type { ReactNode } from "react";
import { Loading, Outcome } from "@/kit/kit";
import type { Mood } from "@/kit/Mascot";

interface PageMessageProps {
  mood: Mood;
  title: string;
  text: string;
  action?: ReactNode;
}

/** Takes the place of a page that can't be shown. */
export const PageMessage = ({
  mood,
  title,
  text,
  action,
}: PageMessageProps) => (
  <Outcome mood={mood} title={title} actions={action}>
    {text}
  </Outcome>
);

export const PageLoading = ({ label }: { label: string }) => (
  <Loading>{label}</Loading>
);
