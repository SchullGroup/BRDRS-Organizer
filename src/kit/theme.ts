"use client";
import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";
const KEY = "brdrs-theme";
const read = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";
const watch = (tell: () => void) => {
  const eye = new MutationObserver(tell);
  eye.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => eye.disconnect();
};
export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* Storage can be blocked; the choice then lasts until reload. */
  }
}
export const useTheme = () =>
  useSyncExternalStore(watch, read, () => "dark" as const);
