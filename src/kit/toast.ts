export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  leaving?: boolean;
}
let list: Toast[] = [];
const heard = new Set<() => void>();
const set = (next: Toast[]) => {
  list = next;
  heard.forEach((f) => f());
};
export const readToasts = () => list;
export const watchToasts = (f: () => void) => {
  heard.add(f);
  return () => {
    heard.delete(f);
  };
};
export function dropToast(id: number) {
  set(list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
  setTimeout(() => set(list.filter((t) => t.id !== id)), 220);
}
/** Say what just happened, in the button's own words: Publish, then "Published". */
export function toast(text: string, action?: Toast["action"]) {
  const id = Date.now() + Math.random();
  set([...list.slice(-2), { id, text, action }]);
  setTimeout(() => dropToast(id), action ? 6000 : 3500);
}
