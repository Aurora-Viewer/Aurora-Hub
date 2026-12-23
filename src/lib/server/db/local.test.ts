import { lt, sql } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { person } from './schema.ts';
import { openForTests } from './testing.ts';

it('refuses a date that is not text, like the real one', async () => {
	const db = await openForTests();
	const now = new Date();
	await expect(db.$count(person, lt(person.createdAt, now))).resolves.toBeGreaterThan(0);
	const asText = sql`${person.createdAt} < ${now.toISOString()}::timestamptz`;
	await expect(db.$count(person, asText)).resolves.toBeGreaterThan(0);
	await expect(db.$count(person, sql`${person.createdAt} < ${now}`)).rejects.toThrow();
}, 60_000);
