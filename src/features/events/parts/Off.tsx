import { Btn, Notice } from "@/kit/kit";
import { eventPath } from "@/config/navigation";
import type { Ev } from "../types";

/** Says so on pages that still list what was for sale at an event that's been cancelled. */
export const Off = ({ e }: { e: Ev }) =>
  e.status === "cancelled" && (
    <Notice
      tone="bad"
      title="This event is cancelled"
      actions={
        <Btn small kind="soft" to={eventPath(e.id, "orders?tab=refunded")}>
          See the refunds
        </Btn>
      }
    >
      Nothing here is on sale any more.
    </Notice>
  );
