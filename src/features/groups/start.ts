/* A template becomes a real draft: the trip, then its plans and checklist, one at a time as if you'd typed them. */
import { itineraryService } from "@/services/itinerary";
import { checklistService } from "@/services/logistics";
import type { TripsContextValue } from "@/stores/trips-context";
import { addDays } from "./lib";
import type { Template } from "./types";

export async function startFromTemplate(
  t: Template,
  b: { name: string; start: string },
  app: TripsContextValue,
) {
  const currency = t.currency ?? "USD",
    id = await app.createTrip(
      {
        name: b.name.trim(),
        destination: null,
        startDate: b.start,
        endDate: addDays(b.start, Math.max(1, t.days.length - 1)),
        rsvpDeadline: null,
        note: "",
        currency,
        budgetPerPerson: t.each,
        deposit: null,
        maxGroupSize: null,
        approvalThreshold: null,
        currencies: [currency],
        approveJoinRequests: true,
        coOrganizersEditMoney: false,
        trustedContacts: true,
      },
      true,
    );
  // The draft is there either way; anything that doesn't save can be typed in.
  const results = await Promise.allSettled([
    ...t.days.flatMap((d, i) =>
      d.plans.map((title) =>
        itineraryService.addPlan(id, {
          title,
          category: "Other",
          date: addDays(b.start, i),
          day: i + 1,
          time: null,
          pricePerPerson: 0,
          holdSpots: false,
          alreadyBooked: false,
          eachPays: false,
          memberIds: null,
        }),
      ),
    ),
    ...t.jobs.map((text) =>
      checklistService.create(id, { text, forEveryone: false }),
    ),
  ]);
  return { id, missed: results.filter((r) => r.status === "rejected").length };
}
