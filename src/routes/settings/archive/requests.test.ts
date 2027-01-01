import { isHttpError, isRedirect, type RequestEvent } from '@sveltejs/kit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bringAddress } from '#lib/address.ts';
import { ENTRIES_IN_A_PART, HEAVIEST_PART } from '#lib/importing.ts';
import { ROLES, rightsOf, type Role } from '#lib/roles.ts';
import { readEntry, takeOut } from '#lib/server/archive.ts';
import type { Database } from '#lib/server/db/index.ts';
import { openForTests } from '#lib/server/db/testing.ts';
import { anEntry } from '#lib/server/import/testing-archive.ts';
import { newPerson } from '#lib/server/import/testing.ts';

// The address that the page of the old task list sends to, as the browser calls it.

vi.mock('$app/paths', () => ({ resolve: (path: string) => path.replace(/^\/?/, '/') }));

let db: Database;
let founder: Awaited<ReturnType<typeof newPerson>>;
const kept = globalThis as typeof globalThis & { auroraHubDatabase?: Promise<Database> };
const { POST } = await import('./entries/+server.ts');
const { load } = await import('./+page.server.ts');

beforeAll(async () => {
	db = await openForTests();
	kept.auroraHubDatabase = Promise.resolve(db);
	founder = await newPerson(db, 'founder');
}, 60_000);
afterAll(() => {
	delete kept.auroraHubDatabase;
});

/** What a request becomes: its answer, or the error or the redirect that stopped it. */
async function call(
	run: (event: never) => unknown,
	body?: unknown,
	role: Role | null = 'founder'
): Promise<{ status: number; answer?: unknown }> {
	const url = new URL(bringAddress, 'https://hub.example');
	const person = role && { ...founder, role, rights: rightsOf(role) };
	const sent = typeof body === 'string' ? body : JSON.stringify(body);
	const request = new Request(url, body === undefined ? {} : { method: 'POST', body: sent });
	const event = { locals: { person }, request, url, params: {} };
	try {
		const answer = await run(event as unknown as RequestEvent as never);
		if (!(answer instanceof Response)) return { status: 200, answer };
		return { status: answer.status, answer: await answer.json() };
	} catch (reason) {
		if (isHttpError(reason)) return { status: reason.status };
		if (isRedirect(reason)) return { status: reason.status, answer: reason.location };
		throw reason;
	}
}

describe('the old task list', () => {
	it('is for the founders', async () => {
		for (const role of ROLES.filter((one) => one !== 'founder')) {
			expect((await call(POST, { entries: [] }, role)).status, role).toBe(403);
			expect((await call(load, undefined, role)).status, role).toBe(403);
		}
		expect((await call(POST, { entries: [] }, null)).status).toBe(303);
	});

	it('comes, also while the hub is open, and says what became of each', async () => {
		const entries = [anEntry(92_010, 'Fold the sails'), { number: 92_011 }, anEntry(92_012, 'Row')];
		expect(await call(POST, { entries })).toEqual({
			status: 200,
			answer: [{ is: 'new' }, { is: 'refused', why: 'unreadable' }, { is: 'new' }]
		});
		expect((await readEntry(db, 92_010)).is).toBe('there');
		await takeOut(db, founder, 92_012);
		expect((await call(POST, { entries })).answer).toEqual([
			{ is: 'same' },
			{ is: 'refused', why: 'unreadable' },
			{ is: 'same' }
		]);
		expect((await readEntry(db, 92_012)).is).toBe('done');
	});

	it('comes in small parts only', async () => {
		const many = Array.from({ length: ENTRIES_IN_A_PART + 1 }, (_, turn) =>
			anEntry(93_000 + turn, 'x')
		);
		expect((await call(POST, { entries: many })).status).toBe(400);
		for (const body of ['', 'x', 'null', '[]', '{}', '{"entries":7}']) {
			expect((await call(POST, body)).status, body).toBe(400);
		}
		expect((await call(POST, 'x'.repeat(HEAVIEST_PART + 1))).status).toBe(413);
		expect((await readEntry(db, 93_000)).is).toBe('never');
	});
});
