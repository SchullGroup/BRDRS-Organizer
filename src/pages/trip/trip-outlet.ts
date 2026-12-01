import { useOutletContext } from "react-router-dom";
import type { Trip } from "@/types/trip";

/** The trip whose pages are open, provided by <TripLayout>. */
export const useTripOutlet = () => useOutletContext<Trip>();
