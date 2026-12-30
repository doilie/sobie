import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "tests/engine/**/*.test.ts",
      "tests/answer-key/**/*.test.ts",
      "tests/db/**/*.test.ts",
    ],
  },
});
