import { useOutletContext } from "react-router-dom";
import type { Ev } from "../types";

/** The event the page is about, found by EventGate. */
export const useEv = () => useOutletContext<Ev>();
