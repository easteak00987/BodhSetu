import { defineConfig } from "@playwright/test";

const brave = "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";

// Needs a build first: `python scripts/check.py` makes one.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  reporter: "line",
  globalSetup: "./e2e/media.ts",
  use: {
    baseURL: "http://localhost:3011",
    launchOptions: { executablePath: process.env.E2E_BROWSER ?? brave },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "python ../scripts/dev.py --e2e",
    url: "http://localhost:3011",
    timeout: 60_000,
  },
});
