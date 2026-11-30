import { z } from "zod";
import { formatMoney } from "@/lib/format";
import type { LockPreview } from "@/services/itinerary";
import type { LockMode, Trip } from "@/types/trip";

export interface PaymentReminderValues {
  memberIds: string[];
  channels: ("push" | "sms" | "email")[];
  message: string;
}

export const paymentReminderSchema = z.object({
  memberIds: z.array(z.string()).min(1, "Add at least one person"),
  channels: z
    .array(z.enum(["push", "sms", "email"]))
    .min(1, "Choose at least one way to send it"),
  message: z
    .string()
    .trim()
    .min(20, "Write a message of at least 20 characters")
    .max(480, "Keep the message under 480 characters"),
});

export interface LockBookingsValues {
  planIds: string[];
  mode: LockMode;
}

/** What locking these plans takes from the wallet, by the backend's quote. */
export const walletNeeded = (preview: LockPreview, planIds: string[]) =>
  preview.quotes
    .filter((q) => q.fromWallet && planIds.includes(q.planId))
    .reduce((sum, q) => sum + q.amount, 0);

/**
 * Only plans in the preview that you may lock: once some are locked, the
 * rest stay ticked. Locking now has to fit in what's in the wallet.
 */
export const lockBookingsSchema = (trip: Trip, preview: LockPreview) =>
  z
    .object({
      planIds: z
        .array(z.string())
        .transform((ids) =>
          ids.filter((id) =>
            preview.quotes.some((q) => q.planId === id && !q.blockedReason),
          ),
        )
        .pipe(z.array(z.string()).min(1, "Choose at least one booking")),
      mode: z.enum(["now", "auto"]),
    })
    .superRefine(({ planIds, mode }, ctx) => {
      if (mode !== "now") return;
      const needed = walletNeeded(preview, planIds);
      if (needed > preview.available) {
        ctx.addIssue({
          code: "custom",
          path: ["planIds"],
          message: `The wallet has ${formatMoney(preview.available, trip.currency)}, ${formatMoney(needed - preview.available, trip.currency)} short. Lock fewer bookings or wait for payments.`,
        });
      }
    });
