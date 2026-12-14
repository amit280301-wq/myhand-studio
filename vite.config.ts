import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative, so that dist/ works from the root of a site or from any folder.
  base: "./",
  plugins: [react()],
  // The PDF libraries are large but only loaded when needed.
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ["src/**/*.test.ts", "tests/**/*.test.ts", "archive/**/*.test.ts"] },
});
