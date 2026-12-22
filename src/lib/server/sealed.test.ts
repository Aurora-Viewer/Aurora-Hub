import { randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Database } from './db/index.ts';
import { openForTests } from './db/testing.ts';
import { keepSecret, readSecret, seal, unseal } from './sealed.ts';

const key = randomBytes(32);
let db: Database;

beforeAll(async () => {
	db = await openForTests();
});

describe('a secret that is locked', () => {
	it('opens with its key only', () => {
		const sealed = seal(key, 'made up, with an é');
		expect(sealed).not.toContain('made');
		expect(unseal(key, sealed)).toBe('made up, with an é');
		expect(unseal(randomBytes(32), sealed)).toBeUndefined();
	});

	it('never looks twice the same, and does not open once changed', () => {
		const sealed = seal(key, 'made up');
		expect(seal(key, 'made up')).not.toBe(sealed);
		const bytes = Buffer.from(sealed, 'base64');
		bytes[bytes.length - 1]! ^= 1;
		expect(unseal(key, bytes.toString('base64'))).toBeUndefined();
		expect(unseal(key, '')).toBeUndefined();
	});

	it('is kept in the database, locked', async () => {
		expect(await readSecret(db, key, 'one')).toBeUndefined();
		await keepSecret(db, key, 'one', 'first');
		await keepSecret(db, key, 'one', 'second');
		expect(await readSecret(db, key, 'one')).toBe('second');
		expect(await readSecret(db, randomBytes(32), 'one')).toBeUndefined();
	});
});
