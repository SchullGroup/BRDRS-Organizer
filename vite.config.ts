import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { demoSite } from "./demo/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    ...demoSite((at, home) => ({
      VITE_API_BASE_URL: `${home}/organizer`,
      VITE_UPLOAD_BASE_URL: `${home}/upload`,
      VITE_SITE_URL: at.website,
      VITE_VENDOR_LOGIN_URL: `${at.vendor}/login`,
      VITE_VENDOR_SIGNUP: `${at.vendor}/join`,
      VITE_SAMPLES: "true",
    })),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
