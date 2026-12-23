import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readIssueNumber } from '../../github.ts';
import { UNDO_LASTS } from '../../progress.ts';
import { rightsOf, type Holder } from '../../roles.ts';
import { readActivity } from '../activity.ts';
import { readPost } from '../board.ts';
import type { Database } from '../db/index.ts';
import { issue, person, post } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { mergePosts, undoDecision } from '../moderation.ts';
import { moveTo, startWork, takeBack } from '../steps.ts';
import { SiteAway, type Asked } from '../way-out.ts';
import { findPlace, keepApp, readConnection, type Means } from './connection.ts';
import { isOpenIssue, leaveIssue, readIssue, whoHas } from './issues.ts';
import { tellGitHub } from './tell.ts';
import { pretendGitHub, pretendIssues } from './pretend.ts';

let db: Database;
const people = {} as Record<'founder' | 'developer' | 'moderator', Holder & { id: string }>;
/** A problem of its own for each test. */
let id: number;

const project = 'Aurora-Viewer/Made-Up';
const now = new Date('2026-06-15T12:00:00Z');
/** What GitHub does with the next calls, if it is not what it always does. */
let instead: ((asked: Asked) => ReturnType<typeof pretendGitHub> | undefined)[] = [];
const asked: string[] = [];
const means: Means = {
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true,
	out: (host, one) => {
		asked.push(`${one.method} ${one.path}`);
		return instead[0]?.(one) ?? pretendGitHub(host, one);
	}
};
const tell = () => tellGitHub(db, means);

const add = async (title = 'Zebra crossing') => {
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title, body: 'It **blinks**, @someone.' })
		.returning({ id: post.id });
	return made!.id;
};

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	vi.spyOn(console, 'error').mockImplementation(() => {});
	db = await openForTests();
	for (const role of ['founder', 'developer', 'moderator'] as const) {
		const [one] = await db
			.insert(person)
			.values({ username: `${role}.test`, role })
			.returning({ id: person.id });
		people[role] = { id: one!.id, rights: rightsOf(role) };
	}
	await keepApp(db, means, 'word');
	await findPlace(db, (await readConnection(db, means))!, people.founder);
}, 60_000);

beforeEach(async () => {
	instead = [];
	asked.length = 0;
	id = await add();
});

const start = (who = people.founder, number?: number, about = id, at = now) =>
	startWork(db, 'problems', about, who, number ? { project, number } : { project }, at);
const line = (who = people.founder, at = now) => readIssue(db, id, who, at);
const status = async (about = id) => (await readPost(db, 'problems', about))?.status;
const onGitHub = async (about = id) => {
	const [had] = await db.select().from(issue).where(eq(issue.postId, about));
	return pretendIssues.get(had?.number ?? 0);
};
const newest = async (about = id) => {
	const [had] = await db.query.postStep.findMany({
		where: (step, { eq }) => eq(step.postId, about),
		orderBy: (step, { desc }) => desc(step.id),
		limit: 1
	});
	return had!.id;
};

describe('"Start fixing"', () => {
	it('plans the post, and makes its issue', async () => {
		expect(await start()).toEqual({ started: true, step: await newest() });
		expect(await status()).toBe('planned');
		expect(await line()).toMatchObject({ number: null, is: 'waiting', open: true, made: true });
		await tell();
		const made = await onGitHub();
		expect(made).toMatchObject({ title: 'Zebra crossing', type: 'Bug', state: 'open' });
		expect(made?.body).toContain(`https://hub.example/problems/${String(id)}\n`);
		expect(made?.body).not.toContain('@someone');
		expect(await line()).toMatchObject({
			number: made?.number,
			address: `https://github.com/${project}/issues/${String(made?.number)}`,
			is: 'open',
			undoable: true
		});
		expect(await line(people.developer)).toMatchObject({ undoable: false });
	});

	it('is for who may decide, once, and not for a post that is over', async () => {
		expect(await start(people.moderator)).toEqual({ refused: 'not-theirs' });
		expect(await start(people.developer)).toMatchObject({ started: true });
		expect(await start()).toEqual({ refused: 'changed' });
		const over = await add();
		await moveTo(db, 'problems', over, people.founder, { from: 'new', to: 'fixed' });
		expect(await start(people.founder, undefined, over)).toEqual({ refused: 'changed' });
		expect(await start(people.founder, undefined, 999_999)).toEqual({ refused: 'gone' });
	});

	it('leaves the status of a post the team already works on', async () => {
		await moveTo(db, 'problems', id, people.founder, { from: 'new', to: 'working' }, now);
		await start();
		expect(await status()).toBe('working');
	});

	it('closes the issue when it is taken back, and opens the same one again', async () => {
		await start();
		await tell();
		const first = await onGitHub();
		await takeBack(db, 'problems', id, await newest(), people.founder.id, now);
		expect(await line()).toMatchObject({ is: 'waiting', open: false });
		await tell();
		expect(first).toMatchObject({ state: 'closed', state_reason: 'not_planned', comments: [] });
		expect(await status()).toBe('new');
		await start(people.developer);
		await tell();
		expect(first).toMatchObject({ state: 'open' });
		expect(await onGitHub()).toBe(first);
	});

	it('never tells GitHub what was taken back before', async () => {
		await start();
		await takeBack(db, 'problems', id, await newest(), people.founder.id, now);
		expect(await line()).toBeUndefined();
		await tell();
		expect(asked.filter((one) => one.startsWith('POST /repos'))).toEqual([]);
		expect(await onGitHub()).toBeUndefined();
	});
});

describe('when GitHub does not answer', () => {
	const away = () => Promise.reject(new SiteAway('away'));

	it('tells it later', async () => {
		instead = [away];
		await start();
		await expect(tell()).rejects.toBeInstanceOf(SiteAway);
		expect(await line()).toMatchObject({ is: 'waiting' });
		instead = [];
		await tell();
		expect(await line()).toMatchObject({ is: 'open' });
	});

	it('does not make the issue twice, when only its answer was lost', async () => {
		const before = pretendIssues.size;
		instead = [
			(one) => (one.path.endsWith('/issues') ? pretendGitHub('', one).then(away) : undefined)
		];
		await start();
		await expect(tell()).rejects.toBeInstanceOf(SiteAway);
		instead = [];
		await tell();
		expect(pretendIssues.size).toBe(before + 1);
		expect(await line()).toMatchObject({ is: 'open', number: (await onGitHub())?.number });
	});

	it('says that GitHub said no, and goes on with the others', async () => {
		instead = [
			({ method }) =>
				method === 'POST' ? Promise.resolve({ status: 410, headers: {}, text: 'gone' }) : undefined
		];
		await start();
		await tell();
		expect(await line()).toMatchObject({ is: 'refused' });
		// Not again at once, but now and then.
		instead = [];
		await tell();
		expect(await line()).toMatchObject({ is: 'refused' });
		await tellGitHub(db, means, true);
		expect(await line()).toMatchObject({ is: 'open' });
	});

	it('makes the issue without its type where there is no such type', async () => {
		instead = [
			({ method, body }) =>
				method === 'POST' && body?.includes('"type"')
					? Promise.resolve({ status: 422, headers: {}, text: 'no such type' })
					: undefined
		];
		await start();
		await tell();
		expect(await onGitHub()).not.toHaveProperty('type');
	});
});

describe('the issue goes along with its post', () => {
	it('is closed with the reason when the post is not planned, and opened by Undo', async () => {
		await start();
		await tell();
		const why = 'The server *decides* this.';
		await moveTo(db, 'problems', id, people.founder, { from: 'planned', to: 'declined', why }, now);
		await tell();
		const there = await onGitHub();
		expect(there).toMatchObject({ state: 'closed', state_reason: 'not_planned' });
		expect(there?.comments).toEqual([
			`Not planned: The server \\*decides\\* this.\n\nhttps://hub.example/problems/${String(id)}`
		]);
		await takeBack(db, 'problems', id, await newest(), people.founder.id, now);
		await tell();
		expect(there).toMatchObject({ state: 'open' });
	});

	it('is left to the developers once the post is fixed', async () => {
		await start();
		await tell();
		asked.length = 0;
		await moveTo(db, 'problems', id, people.founder, { from: 'planned', to: 'fixed' }, now);
		await tell();
		expect(asked).toEqual([]);
	});

	it('is a double when the post is merged, and comes back with it', async () => {
		const into = await add('Zebra crossing blinks');
		await start(people.founder, undefined, into);
		await start();
		await tell();
		const [goes, stays] = [await onGitHub(), await onGitHub(into)];
		const merged = await mergePosts(db, people.founder, id, into);
		await tell();
		expect(goes).toMatchObject({ state: 'closed', state_reason: 'duplicate' });
		expect(goes?.comments).toEqual([
			`It says the same as #${String(stays?.number)}, https://hub.example/problems/${String(into)}`
		]);
		await undoDecision(db, people.founder, merged!.id);
		await tell();
		expect(goes).toMatchObject({ state: 'open' });
	});

	it('is in the activity log', async () => {
		await start(people.founder, undefined, id, new Date());
		await tell();
		const { number } = (await onGitHub())!;
		const { rows } = await readActivity(db, 5);
		expect(rows.map(({ deed }) => deed)).toContainEqual(
			expect.objectContaining({ is: 'issue', number, made: true })
		);
	});
});

describe('an issue that was there already', () => {
	beforeEach(() => db.delete(issue));

	it('is linked, and only unlinked again: it stays as it is on GitHub', async () => {
		const connection = (await readConnection(db, means))!;
		const there = { ...connection, place: connection.place! };
		expect(await isOpenIssue(there, 7)).toBe(true);
		expect(await isOpenIssue(there, 8)).toBe(false);
		expect(await start(people.moderator, 7)).toEqual({ started: true });
		// A moderator has no such right on the page: here, only the status tells who may decide.
		expect(await status()).toBe('new');
		expect(await whoHas(db, { project, number: 7 })).toBe(id);
		expect(await leaveIssue(db, id, people.moderator)).toBe(false);
		expect(await leaveIssue(db, id, people.developer)).toBe(true);
		expect(await start(people.developer, 7)).toMatchObject({ started: true });
		expect(await status()).toBe('planned');
		await takeBack(db, 'problems', id, await newest(), people.developer.id, now);
		expect(await line()).toBeUndefined();
		await tell();
		expect(pretendIssues.get(7)).toMatchObject({ state: 'open' });
	});

	it('is closed when the post is not planned', async () => {
		await start(people.founder, 7);
		await moveTo(
			db,
			'problems',
			id,
			people.founder,
			{ from: 'planned', to: 'declined', why: 'No.' },
			now
		);
		await tell();
		expect(pretendIssues.get(7)).toMatchObject({ state: 'closed' });
	});

	it('is opened again with a post nobody decided about yet', async () => {
		const into = await add('Zebra crossing twice');
		await start(people.moderator, 7);
		for (const undo of [
			async () => {
				const merged = await mergePosts(db, people.founder, id, into);
				return () => undoDecision(db, people.founder, merged!.id);
			},
			async () => {
				await moveTo(db, 'problems', id, people.founder, {
					from: 'new',
					to: 'declined',
					why: 'No.'
				});
				const step = await newest();
				return () => takeBack(db, 'problems', id, step, people.founder.id);
			}
		]) {
			const back = await undo();
			await tell();
			expect(pretendIssues.get(7)).toMatchObject({ state: 'closed' });
			await back();
			await tell();
			expect(pretendIssues.get(7)).toMatchObject({ state: 'open' });
		}
	});

	it('has a number, alone or in its address', () => {
		expect(readIssueNumber(' #6412 ')).toBe(6412);
		expect(readIssueNumber(`https://github.com/${project}/issues/6412#issuecomment-1`)).toBe(6412);
		expect(readIssueNumber(`https://github.com/${project}/pull/6412`)).toBeUndefined();
		expect(readIssueNumber('6412 or so')).toBeUndefined();
	});
});

describe('taking back an issue whose post was already planned', () => {
	it('is for who asked for it, for an hour', async () => {
		await moveTo(db, 'problems', id, people.founder, { from: 'new', to: 'planned' }, now);
		await start();
		await tell();
		expect(await leaveIssue(db, id, people.developer, now)).toBe(false);
		const late = new Date(now.getTime() + UNDO_LASTS + 1);
		expect(await leaveIssue(db, id, people.founder, late)).toBe(false);
		expect(await leaveIssue(db, id, people.founder, now)).toBe(true);
		await tell();
		expect(await onGitHub()).toMatchObject({ state: 'closed' });
		expect(await status()).toBe('planned');
	});
});
