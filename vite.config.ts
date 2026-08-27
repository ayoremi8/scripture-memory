import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // .ts specs run in node; .tsx specs opt into jsdom with a docblock, so the
    // fast pure-logic suite is never slowed down by a DOM it does not use.
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["src/test-setup.ts"],
    // jsdom only provides localStorage when the document has a real origin. On
    // the default opaque origin it is undefined, and every persistence test
    // silently passes through a session that never saved anything.
    environmentOptions: { jsdom: { url: "http://localhost/" } },
  },
});
