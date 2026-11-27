import { Stepper } from "@/components/ui/Stepper";

const STEPS = ["Trip details", "Budget & guardrails", "Invite people"];

/** 1-based: 1 and 2 are the trip form, 3 is the invite page. */
export type TripStep = 1 | 2 | 3;

/** Where you are in setting up a trip. */
export const TripStepper = ({ current }: { current: TripStep }) => (
  <Stepper steps={STEPS} current={current} />
);
