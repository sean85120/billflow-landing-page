import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: "http://localhost:4174", locale: "zh-TW" },
  webServer: { command: "npx vite preview --port 4174 --strictPort --bypass-lock", port: 4174 },
});
