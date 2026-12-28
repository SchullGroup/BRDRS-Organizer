import { useNavigate } from "react-router-dom";

/** The kit's navigation, for React Router. */
export const useKitGo = () => useNavigate() as (to: string) => void;
