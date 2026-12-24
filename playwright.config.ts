import { defineConfig } from '@playwright/test';

// The real steps in a real browser, on a hub of its own with the made-up posts, forgotten at the
// end. It uses the browser of the machine, so there is nothing to download: Edge on Windows, Chrome
// elsewhere, or the one E2E_BROWSER names. E2E_PORT is for two of them at once on one PC.
const PORT = Number(process.env.E2E_PORT ?? 5198);
const ALONE = 'alone/*.test.ts';

export default defineConfig({
	testDir: 'e2e',
	outputDir: 'test-results',
	fullyParallel: true,
	workers: 2,
	forbidOnly: !!process.env.CI,
	// For a whole test: some follow three people through many pages, and the machines of GitHub are not
	// as fast every day. What is awaited in a test keeps its own shorter time.
	timeout: 60_000,
	reporter: 'list',
	use: {
		baseURL: `http://localhost:${String(PORT)}`,
		channel: process.env.E2E_BROWSER ?? (process.platform === 'win32' ? 'msedge' : 'chrome'),
		locale: 'en-US',
		// A button that is not there is said at once.
		actionTimeout: 10_000,
		trace: 'retain-on-failure'
	},
	projects: [
		{
			name: 'desktop',
			testIgnore: ALONE,
			use: { viewport: { width: 1440, height: 900 } }
		},
		{
			name: 'phone',
			testIgnore: ALONE,
			use: { viewport: { width: 390, height: 844 }, hasTouch: true }
		},
		// What it changes would be in the way of the others.
		{
			name: 'alone',
			testMatch: ALONE,
			workers: 1,
			dependencies: ['desktop', 'phone'],
			use: { viewport: { width: 1440, height: 900 } }
		}
	],
	webServer: {
		command: `npm run dev -- --port ${String(PORT)} --strictPort --bypass-lock`,
		url: `http://localhost:${String(PORT)}/problems`,
		// Its own cache too, so that a "npm run dev" already open is not in the way.
		env: { DATABASE_URL: 'memory://', VITE_CACHE: 'node_modules/.vite-e2e' },
		reuseExistingServer: false
	}
});
