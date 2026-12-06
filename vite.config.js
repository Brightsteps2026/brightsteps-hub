import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// App version shown in error reports: the commit Vercel is building, or the build time.
const version = (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7) || new Date().toISOString().slice(0, 16);

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) }
});
