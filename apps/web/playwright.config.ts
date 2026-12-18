import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: "http://localhost:3100",
    headless: true,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  webServer: {
    command:
      "STELLORA_TEST=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54325 NEXT_PUBLIC_SUPABASE_ANON_KEY=test-public-key SUPABASE_SERVICE_ROLE_KEY=test-server-secret npm run dev -- --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: 120000,
  },
  reporter: "list",
});
