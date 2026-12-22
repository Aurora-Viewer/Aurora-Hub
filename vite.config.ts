import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	cacheDir: process.env.VITE_CACHE ?? 'node_modules/.vite',
	// Every page is read when "npm run dev" starts. A library found later would reload the open pages.
	optimizeDeps: { entries: ['src/**/*.svelte'] },
	plugins: [
		sveltekit({
			adapter: adapter(),
			// The commit it was built from, given by the workflow that builds it.
			version: { name: process.env.HUB_VERSION || 'pc' },
			compilerOptions: {
				// Svelte 5's runes everywhere, except in libraries that are not there yet.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// The browser runs and loads only what comes from the hub itself.
			csp: {
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self', 'unsafe-inline'],
					// "blob:" is a picture someone chose, before it is sent.
					'img-src': ['self', 'data:', 'blob:'],
					'object-src': ['none'],
					'base-uri': ['self'],
					// The button that makes the app of the hub on GitHub: src/lib/server/github/app.ts.
					'form-action': ['self', 'https://github.com'],
					'frame-ancestors': ['none']
				}
			}
		})
	],
	test: {
		environment: 'node',
		include: ['src/**/*.test.ts'],
		// Many tests open a database at the same time.
		hookTimeout: 60_000,
		expect: { requireAssertions: true }
	}
});
