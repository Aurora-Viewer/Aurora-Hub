import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Status } from '../board.ts';
import { rightsOf, type Role } from '../roles.ts';
import type { Database } from './db/index.ts';
import { decision, person, post, setting, vote } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { findPlace, disconnect, keepApp, readConnection, type Means } from './github/connection.ts';
import { followGitHub } from './github/follow.ts';
import { readIssue } from './github/issues.ts';
import { tellGitHub } from './github/tell.ts';
import { pretendGitHub, pretendIssues } from './github/pretend.ts';
import { mergePosts, putOff, readQueue, undoDecision } from './moderation.ts';
import { setSetting } from './settings.ts';
import { moveTo, readSteps, startWork, takeBack } from './steps.ts';

let db: Database;
let founder: { id: string; rights: ReturnType<typeof rightsOf> };
let voters: string[];
/** An idea of its own for each test. */
let id: number;

const project = 'Aurora-Viewer/Made-Up';
const means: Means = {
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true,
	out: pretendGitHub
};

const connect = async () => {
	await keepApp(db, means, 'word');
	await findPlace(db, (await readConnection(db, means))!, founder);
};

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	db = await openForTests();
	const [made] = await db
		.insert(person)
		.values({ username: 'founder.test', role: 'founder' })
		.returning({ id: person.id });
	founder = { id: made!.id, rights: rightsOf('founder') };
	const others = Array.from({ length: 12 }, (_, turn) => ({
		username: `voter${String(turn)}.test`
	}));
	voters = (await db.insert(person).values(others).returning({ id: person.id })).map(
		(one) => one.id
	);
	await connect();
}, 60_000);

beforeEach(async () => {
	await db.delete(post);
	await db.delete(setting).where(eq(setting.name, 'votes-ready'));
	await setSetting(db, founder, 'votes-ready', 5);
	id = await idea('Zebra crossing');
});

async function idea(title: string) {
	const [made] = await db
		.insert(post)
		.values({ kind: 'idea', title, body: 'x' })
		.returning({ id: post.id });
	return made!.id;
}

const votes = (from: number, to: number, postId = id, createdAt = new Date()) =>
	db
		.insert(vote)
		.values(voters.slice(from, to).map((personId) => ({ postId, personId, createdAt })));
const asks = async (role: Role = 'founder') => {
	const { now, count } = await readQueue(db, { ...founder, role, rights: rightsOf(role) });
	return now && { id: now.id, is: now.item.is, count };
};
const there = async () => pretendIssues.get((await readIssue(db, id, founder))?.number ?? 0)!;
const closeThere = async (reason = 'not_planned') => {
	Object.assign(await there(), { state: 'closed', state_reason: reason });
	await followGitHub(db, means);
};
const start = async () => {
	const done = await startWork(db, 'ideas', id, founder, { project });
	await tellGitHub(db, means);
	return 'step' in done ? done.step! : 0;
};
const move = (from: Status, to: Status, why?: string) =>
	moveTo(db, 'ideas', id, founder, { from, to, why });
const state = async () => (await readIssue(db, id, founder))?.is;

describe('a post that many residents want', () => {
	it('is asked about once it has the votes, to whoever decides', async () => {
		await votes(0, 4);
		expect(await asks()).toBeUndefined();
		await votes(4, 5);
		expect(await asks()).toEqual({ id, is: 'ready', count: 1 });
		expect(await asks('developer')).toMatchObject({ is: 'ready' });
		expect(await asks('moderator')).toBeUndefined();
	});

	it('comes with the most wanted first', async () => {
		await votes(0, 5);
		const more = await idea('Lanterns');
		await votes(0, 6, more);
		expect(await asks()).toEqual({ id: more, is: 'ready', count: 2 });
	});

	it('is not asked about once the team said yes or no', async () => {
		await votes(0, 6);
		const step = await start();
		expect(await asks()).toBeUndefined();
		await takeBack(db, 'ideas', id, step, founder.id);
		expect(await asks()).toMatchObject({ is: 'ready' });
		await tellGitHub(db, means);
		await followGitHub(db, means);
		// The hub closed that issue itself.
		expect(await asks()).toMatchObject({ is: 'ready' });
		await move('new', 'declined', 'No.');
		expect(await asks()).toBeUndefined();
	});

	it('waits for as many votes again after “Not yet”, and Undo asks again', async () => {
		const hour = 60 * 60 * 1000;
		const then = new Date(Date.now() - 3 * hour);
		await votes(0, 6, id, then);
		const late = new Date(then.getTime() + hour);
		const said = await putOff(db, founder, id, late);
		expect(said).toMatchObject({ what: 'not-yet', post: { id } });
		expect(await asks()).toBeUndefined();
		await votes(6, 10);
		expect(await asks()).toBeUndefined();
		await votes(10, 11);
		expect(await asks()).toMatchObject({ is: 'ready' });

		await db.delete(vote).where(eq(vote.personId, voters[10]!));
		expect(await asks()).toBeUndefined();
		expect(await undoDecision(db, founder, said!.id, late)).toMatchObject({ what: 'not-yet' });
		expect(await asks()).toMatchObject({ is: 'ready' });
		expect(await db.$count(decision)).toBe(1);
	});

	it('counts the votes it had on the board it came from, which “Not yet” answers too', async () => {
		await db.update(post).set({ oldVotes: 4 }).where(eq(post.id, id));
		expect(await asks()).toBeUndefined();
		await votes(0, 1);
		expect(await asks()).toEqual({ id, is: 'ready', count: 1 });
		const more = await idea('Lanterns');
		await votes(0, 6, more);
		expect(await asks()).toEqual({ id: more, is: 'ready', count: 2 });
		await db.update(post).set({ oldVotes: 9 }).where(eq(post.id, id));
		expect(await asks()).toEqual({ id, is: 'ready', count: 2 });
		await db.delete(post).where(eq(post.id, more));

		await putOff(db, founder, id);
		expect(await asks()).toBeUndefined();
		const later = new Date(Date.now() + 1000);
		await votes(1, 5, id, later);
		expect(await asks()).toBeUndefined();
		// Those of a post that joins it since are new for it, as long as it is there.
		const joins = await idea('Zebra crossings');
		await db.update(post).set({ oldVotes: 1 }).where(eq(post.id, joins));
		const merged = await mergePosts(db, founder, joins, id, later);
		expect(await asks()).toEqual({ id, is: 'ready', count: 1 });
		await undoDecision(db, founder, merged!.id, later);
		expect(await asks()).toBeUndefined();
	});

	it('says on GitHub how many want it, with those from before', async () => {
		await db.update(post).set({ oldVotes: 40 }).where(eq(post.id, id));
		await votes(0, 2);
		await start();
		expect((await there()).body).toContain('42 people want this');
	});

	it('is not asked about without GitHub', async () => {
		await votes(0, 6);
		await disconnect(db, founder);
		expect(await asks()).toBeUndefined();
		await connect();
		expect(await asks()).toMatchObject({ is: 'ready' });
	});
});

describe('an issue closed on GitHub as not planned', () => {
	it('asks why, once, and nothing is told to the residents', async () => {
		await start();
		await closeThere();
		expect(await asks()).toEqual({ id, is: 'closed', count: 1 });
		expect((await readSteps(db, id)).map((one) => one.status)).toEqual(['planned']);
		expect(await asks('moderator')).toBeUndefined();
		await followGitHub(db, means);
		expect(await asks()).toMatchObject({ is: 'closed' });

		const done = await move('planned', 'declined', 'The server decides.');
		await tellGitHub(db, means);
		await followGitHub(db, means);
		expect(await asks()).toBeUndefined();

		// Undo: the question is back, and the issue stays closed.
		await takeBack(db, 'ideas', id, 'step' in done ? done.step : 0, founder.id);
		await tellGitHub(db, means);
		await followGitHub(db, means);
		expect(await asks()).toMatchObject({ is: 'closed' });
		expect(await state()).toBe('closed');
	});

	it('is opened again when the team does it after all', async () => {
		await start();
		await closeThere('duplicate');
		await start();
		expect(await asks()).toBeUndefined();
		expect(await state()).toBe('open');
		expect((await there()).state).toBe('open');
		await followGitHub(db, means);
		expect(await asks()).toBeUndefined();
	});

	it('is not asked about when it is done, or when the hub closed it', async () => {
		await start();
		await closeThere('completed');
		expect(await asks()).toBeUndefined();

		id = await idea('Lanterns');
		await start();
		await move('planned', 'declined', 'No.');
		await tellGitHub(db, means);
		await followGitHub(db, means);
		await move('declined', 'review');
		expect(await asks()).toBeUndefined();
	});

	it('is forgotten when someone opens it again there, or moves the post here', async () => {
		await start();
		await closeThere();
		Object.assign(await there(), { state: 'open', state_reason: 'reopened' });
		await followGitHub(db, means);
		expect(await asks()).toBeUndefined();

		await closeThere();
		expect(await asks()).toMatchObject({ is: 'closed' });
		await move('planned', 'working');
		await tellGitHub(db, means);
		expect(await asks()).toBeUndefined();
		expect(await state()).toBe('open');
	});

	it('asks again after a merge that was undone', async () => {
		await start();
		await closeThere('duplicate');
		const into = await idea('Zebra crossings');
		const merged = await mergePosts(db, founder, id, into);
		expect(await asks()).toBeUndefined();
		await undoDecision(db, founder, merged!.id);
		expect(await asks()).toMatchObject({ id, is: 'closed' });
		expect(await state()).toBe('closed');
	});
});
