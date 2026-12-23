import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { MOST_TOKENS } from '../../agents.ts';
import { rightsOf, type Role } from '../../roles.ts';
import type { Database } from '../db/index.ts';
import { agentToken, person, roleRight } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import {
	collectTokens,
	makeToken,
	readAgent,
	readTokens,
	startTokenAgain,
	stopToken
} from './tokens.ts';

let db: Database;
let ids: Record<Role, string>;
const NOW = new Date('2026-12-01T12:00:00Z');
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const DAY = 24 * 60;

beforeAll(async () => {
	db = await openForTests();
	const roles: Role[] = ['resident', 'moderator', 'developer', 'manager', 'founder'];
	const made = await db
		.insert(person)
		.values(roles.map((role) => ({ username: `${role}.one`, role })))
		.returning({ id: person.id, role: person.role });
	ids = Object.fromEntries(made.map(({ id, role }) => [role, id])) as typeof ids;
}, 60_000);
beforeEach(async () => {
	await db.delete(agentToken);
	await db.delete(roleRight);
});

async function make(role: Role, writes = true, days: 30 | 90 | 365 = 90, now = NOW) {
	const who = { id: ids[role], rights: rightsOf(role) };
	const token = await makeToken(db, who, { name: `Agent of ${role}`, days, writes }, now);
	expect(token).toMatch(/^ahub_[\w-]{43}$/);
	return token ?? '';
}

it('opens the hub for its owner, with their name and the name of the token', async () => {
	const token = await make('developer');
	const agent = await readAgent(db, token, at(1));
	expect(agent?.person).toMatchObject({
		id: ids.developer,
		username: 'developer.one',
		role: 'developer',
		via: 'Agent of developer'
	});
	expect(agent?.writes).toBe(true);
	const [row] = await db.select().from(agentToken);
	expect(JSON.stringify(row)).not.toContain(token);
	expect(row?.lastUsedAt).toEqual(at(1));
	expect(await readAgent(db, `${token}x`, at(1))).toBeUndefined();
	expect(await readAgent(db, token.slice(5), at(1))).toBeUndefined();
});

it('never gives an agent a decision, even one of a founder', async () => {
	const agent = await readAgent(db, await make('founder'), at(1));
	expect(agent?.person.rights.toSorted()).toEqual(
		['change-posts', 'crashes', 'link-github', 'tasks', 'test-bench', 'write-api'].toSorted()
	);
	const reader = await readAgent(db, await make('founder', false), at(1));
	expect(reader?.person.rights.toSorted()).toEqual(['crashes', 'tasks', 'test-bench']);
	expect(reader?.writes).toBe(false);
});

it('only reads for a resident, whatever the form says', async () => {
	const agent = await readAgent(db, await make('resident', true), at(1));
	expect(agent?.writes).toBe(false);
	expect(agent?.person.rights).toEqual([]);
	expect((await readTokens(db, ids.resident, at(1)))[0]?.writes).toBe(false);
});

it('follows the role of its owner from one request to the next', async () => {
	const token = await make('developer');
	await db.insert(roleRight).values({ role: 'developer', right: 'write-api', has: false });
	expect((await readAgent(db, token, at(1)))?.writes).toBe(false);
	await db.delete(roleRight);
	await db.update(person).set({ role: 'resident' }).where(eq(person.id, ids.developer));
	expect((await readAgent(db, token, at(1)))?.person.rights).toEqual([]);
	await db.update(person).set({ role: 'developer' }).where(eq(person.id, ids.developer));
	expect((await readAgent(db, token, at(1)))?.writes).toBe(true);
});

it('ends by itself', async () => {
	const token = await make('developer', true, 30);
	expect(await readAgent(db, token, at(30 * DAY - 1))).toBeDefined();
	expect(await readAgent(db, token, at(30 * DAY))).toBeUndefined();
	expect(await readTokens(db, ids.developer, at(30 * DAY))).toEqual([]);
});

it('stops at once, and starts again within the hour, for its owner only', async () => {
	const token = await make('developer');
	const [one] = await readTokens(db, ids.developer, at(1));
	const id = one?.id ?? '';
	expect(await stopToken(db, ids.manager, id, at(2))).toBeUndefined();
	expect(await stopToken(db, ids.developer, id, at(2))).toBe('Agent of developer');
	expect(await readAgent(db, token, at(3))).toBeUndefined();
	expect(await readTokens(db, ids.developer, at(3))).toEqual([]);
	expect(await startTokenAgain(db, ids.manager, id, at(3))).toBeUndefined();
	expect(await startTokenAgain(db, ids.developer, id, at(3))).toBe('Agent of developer');
	expect(await readAgent(db, token, at(4))).toBeDefined();
	await stopToken(db, ids.developer, id, at(5));
	expect(await startTokenAgain(db, ids.developer, id, at(66))).toBeUndefined();
	// The next one made takes the old rows away.
	await make('manager', true, 90, at(70));
	expect(await db.$count(agentToken)).toBe(1);
});

it('has a most for each person', async () => {
	for (let count = 0; count < MOST_TOKENS; count += 1) await make('developer');
	const who = { id: ids.developer, rights: rightsOf('developer') };
	const more = { name: 'One more', days: 90, writes: false } as const;
	expect(await makeToken(db, who, more, NOW)).toBeUndefined();
	await make('manager');
	expect(await makeToken(db, who, more, at(90 * DAY))).toBeDefined();
});

it('is in what the hub has about someone, without the secret', async () => {
	const token = await make('developer');
	const mine = await collectTokens(db, ids.developer);
	expect(mine).toMatchObject([{ name: 'Agent of developer', access: 'read and write' }]);
	expect(JSON.stringify(mine)).not.toContain(token);
	expect(await collectTokens(db, ids.manager)).toEqual([]);
	await db.delete(person).where(eq(person.id, ids.founder));
	expect(await db.$count(agentToken)).toBe(1);
});
