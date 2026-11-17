
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      include: [
        "lib/search/**/*.ts",
        "lib/embeddings/**/*.ts",
        "lib/documents/**/*.ts",
      ],
      exclude: ["**/*.test.ts"],
    },
  },
});
