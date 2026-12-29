"use client";
import { Moon, Sun } from "lucide-react";
import { setTheme, useTheme } from "./theme";

export function ThemeButton() {
  const dark = useTheme() === "dark";
  return (
    <button
      type="button"
      aria-label={dark ? "Use the light theme" : "Use the dark theme"}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="grid size-10 pointer-coarse:size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-(--raise) text-(--text)"
    >
      {dark ? (
        <Sun aria-hidden className="size-4.5" />
      ) : (
        <Moon aria-hidden className="size-4.5" />
      )}
    </button>
  );
}
