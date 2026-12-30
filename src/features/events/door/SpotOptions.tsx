import { day as dayName } from "../lib";
import { useEv } from "../parts/useEv";
import { gates, sessions, stands, type Spot } from "./spots";

/** Gates first, then anywhere else badges get scanned. */
export function SpotOptions() {
  const e = useEv();
  const rooms = sessions(e);
  const booths = stands(e);
  const list = (items: Spot[]) =>
    items.map((s) => (
      <option key={s.id} value={s.id}>
        {s.day ? `${s.name}, ${dayName(s.day)}` : s.name}
      </option>
    ));
  if (!rooms.length && !booths.length) return list(gates(e));
  return (
    <>
      <optgroup label="Gates">{list(gates(e))}</optgroup>
      {rooms.length > 0 && <optgroup label="Sessions">{list(rooms)}</optgroup>}
      {booths.length > 0 && <optgroup label="Stands">{list(booths)}</optgroup>}
    </>
  );
}
