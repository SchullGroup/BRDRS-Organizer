import { Steps } from "@/kit/kit";

/** Where you are in a few steps. `current` is 1-based. */
export const Stepper = ({
  steps,
  current,
}: {
  steps: readonly string[];
  current: number;
}) => <Steps now={current} names={[...steps]} />;
