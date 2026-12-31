import { defineConfig } from "vitest/config";

const url = process.env.TEST_DATABASE_URL ?? "postgres://loomstock:loomstock@localhost:5432/loomstock_test";
export default defineConfig({ resolve: { alias: { "@": import.meta.dirname } }, test: { include: ["{loom,server}/**/*.test.ts"], env: { DATABASE_URL: url }, testTimeout: 30_000 } });
