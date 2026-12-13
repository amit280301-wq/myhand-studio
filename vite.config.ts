import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // The PDF libraries are large but load from local disk.
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ["src/**/*.test.ts", "tests/**/*.test.ts", "archive/**/*.test.ts"] },
});
