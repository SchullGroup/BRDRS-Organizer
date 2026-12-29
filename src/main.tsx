import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./fonts.css";
import App from "./App.tsx";
import { z } from "zod";
import { friendlyZodIssue } from "./lib/validation-messages";
import "./kit/strayPress";
import "./kit/sideways";

// Plain-language defaults for every schema; messages set in a schema still win.
z.config({ customError: (issue) => friendlyZodIssue(issue) });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
