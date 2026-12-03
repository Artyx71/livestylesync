import { defineConfig, devices } from "@playwright/test";

const externalURL = process.env.LSS_BASE_URL;
const baseURL = externalURL || "http://localhost:5173";

export default defineConfig({
	testDir: process.env.LSS_TEST_DIR || "./e2e",
	timeout: 30_000,
	expect: { timeout: 6_000 },
	fullyParallel: false,
	// Тесты ручного редактора меняют одну и ту же CSS-фикстуру.
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? "github" : "line",
	use: {
		baseURL,
		trace: "on-first-retry",
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] },
		},
	],
	webServer: externalURL ? undefined : {
		command: "pnpm dev",
		url: baseURL,
		reuseExistingServer: !process.env.CI,
		timeout: 30_000,
	},
});
