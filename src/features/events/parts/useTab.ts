import { useSearchParams } from "react-router-dom";

/** Tabs kept in the address, so a link can open the right one. `?new=1` opens that tab's form. */
export function useTab<T extends string>(tabs: readonly T[]) {
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab") as T | null;
  const tab = asked && tabs.includes(asked) ? asked : tabs[0];
  const at = (change: Record<string, string>) => {
    const next = new URLSearchParams(tab === tabs[0] ? {} : { tab });
    for (const [k, v] of Object.entries(change)) next.set(k, v);
    setParams(next, { replace: true });
  };
  return {
    tab,
    pick: (t: T) =>
      setParams(t === tabs[0] ? {} : { tab: t }, { replace: true }),
    adding: params.get("new") !== null,
    add: () => at({ new: "1" }),
    close: () => at({}),
  };
}
