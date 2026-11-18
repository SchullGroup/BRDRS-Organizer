import { z } from "zod";
import { formatNaira } from "@/lib/format";
import { planTotal } from "@/lib/trip-stats";
import type { Trip } from "@/types/trip";

export interface PaymentReminderValues {
  memberIds: string[];
  channels: ("push" | "sms" | "email")[];
  message: string;
  cadence: "once" | "until-paid";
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
  cadence: z.enum(["once", "until-paid"]),
});

export interface LockBookingsValues {
  planIds: string[];
  mode: "now" | "auto";
}

/** Locking now has to fit in what's in the wallet. */
export const lockBookingsSchema = (trip: Trip) =>
  z
    .object({
      planIds: z.array(z.string()).min(1, "Choose at least one booking"),
      mode: z.enum(["now", "auto"]),
    })
    .superRefine(({ planIds, mode }, ctx) => {
      if (mode !== "now") return;
      const needed = trip.plans
        .filter((p) => planIds.includes(p.id))
        .reduce((sum, p) => sum + planTotal(p), 0);
      if (needed > trip.walletBalance) {
        ctx.addIssue({
          code: "custom",
          path: ["planIds"],
          message: `The wallet has ${formatNaira(trip.walletBalance)}, ${formatNaira(needed - trip.walletBalance)} short. Lock fewer bookings or wait for payments.`,
        });
      }
    });
