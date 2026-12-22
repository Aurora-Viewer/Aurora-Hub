import { defineConfig } from 'drizzle-kit';

// Only `npm run db:generate` reads this: it compares the schema with the last migration and
// writes the next one. The hub applies the migrations itself when it starts.
export default defineConfig({
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle',
	dialect: 'postgresql',
	strict: true
});
