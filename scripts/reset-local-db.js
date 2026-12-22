// Forgets the local database: the next "npm run dev" makes a new one, with its made-up posts.
import { rm } from 'node:fs/promises';

await rm(new URL('../.data', import.meta.url), { recursive: true, force: true });
console.log('Local database removed. Stop and start "npm run dev" to make a new one.');
