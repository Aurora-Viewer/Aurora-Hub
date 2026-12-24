import { randomBytes } from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Board } from '../../board.ts';
import type { BroughtPost } from '../../import.ts';
import type { Arrived } from '../../importing.ts';
import { readActivity } from '../activity.ts';
import { readBell } from '../bell.ts';
import { readBoard, setVote } from '../board.ts';
import { giveBackWritten } from '../brought.ts';
import { eraseRemovedComments, REMOVED_LASTS } from '../comments.ts';
import type { Database } from '../db/index.ts';
import {
	comment,
	epic,
	epicItem,
	follow,
	githubAccount,
	issue,
	post,
	postStep,
	vote,
	work
} from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { findPlace, keepApp, readConnection, type Means } from '../github/connection.ts';
import { followGitHub } from '../github/follow.ts';
import { pretendAccounts, pretendGitHub, pretendIssues } from '../github/pretend.ts';
import { tellGitHub } from '../github/tell.ts';
import { setPostHidden } from '../hiding.ts';
import { mergePosts, undoDecision } from '../moderation.ts';
import { deleteAccount } from '../profile.ts';
import { moveTo } from '../steps.ts';
import type { Asked } from '../way-out.ts';
import { readHolder } from '../work.ts';
import { bringPosts } from './bring.ts';
import { aComment, aPost, closeHub, later, newPerson, NOW, PROJECT } from './testing.ts';

let db: Database;
let founder: Awaited<ReturnType<typeof newPerson>>;
const HOUR = 60 * 60 * 1000;

const bring = async (posts: unknown[], at = NOW, project = PROJECT) =>
	(await bringPosts(db, founder, { project, posts }, at)) ?? [];
/** Brings one, and says what became of it. */
const bringOne = async (one: BroughtPost, at = NOW) => (await bring([one], at))[0] as Arrived;

const find = async ({ source, number }: Pick<BroughtPost, 'source' | 'number'>) => {
	const [found] = await db
		.select()
		.from(post)
		.where(and(eq(post.source, source), eq(post.sourceNumber, number)));
	return found!;
};
const stepsOf = async (one: BroughtPost) =>
	db
		.select()
		.from(postStep)
		.where(eq(postStep.postId, (await find(one)).id))
		.orderBy(asc(postStep.id));
const commentsOn = (postId: number) =>
	db.select().from(comment).where(eq(comment.postId, postId)).orderBy(asc(comment.id));
const votesOf = async (one: BroughtPost) => (await find(one)).oldVotes;
const search = async (board: Board, text: string) => {
	const { posts } = await readBoard(db, board, { text, sort: 'popular', rows: 10 });
	return posts.map(({ title }) => title);
};

beforeAll(async () => {
	db = await openForTests();
	founder = await newPerson(db, 'founder');
}, 60_000);
beforeEach(() => closeHub(db));

describe('a post that is new here', () => {
	it('comes with everything it had, and nobody of the hub on it', async () => {
		const one = aPost({
			kind: 'problem',
			status: 'planned',
			title: 'The zeppelin blinks',
			steps: 'Look at the zeppelin.',
			team: true,
			account: 77,
			said: { at: '2026-11-02T10:00:00.000Z', text: 'We will.' },
			comments: [aComment({ team: true, account: 78 }), aComment({ body: 'Me too.' })]
		});
		expect(await bringOne(one)).toEqual({ is: 'new', lacks: [] });
		const made = await find(one);
		expect(made).toMatchObject({
			kind: 'problem',
			title: one.title,
			body: one.body,
			steps: one.steps,
			status: 'planned',
			createdAt: new Date(one.at),
			authorId: null,
			byTeam: true,
			sourceAccount: 77,
			oldVotes: 4,
			hidden: null
		});
		expect(await commentsOn(made.id)).toMatchObject(
			one.comments.map(({ number, body, at, team, account = null }) => ({
				sourceNumber: number,
				sourceAccount: account,
				body,
				byTeam: team,
				authorId: null,
				createdAt: new Date(at)
			}))
		);
		for (const table of [vote, follow]) {
			expect(await db.$count(table, eq(table.postId, made.id))).toBe(0);
		}
	});

	it('is found by its words', async () => {
		const one = aPost({ title: 'Quokka on the roofs', body: 'It eats the thatch.' });
		await bringOne(one);
		expect(await search('ideas', 'quokka')).toEqual([one.title]);
		// So that someone who writes the same thing is shown this one.
		expect(await find(one)).toMatchObject({
			titleWords: ['quokka', 'roof'],
			bodyWords: ['eats', 'thatch']
		});
	});

	it('says what the team said, when it said it, and nobody did it', async () => {
		const at = '2026-11-02T10:00:00.000Z';
		const one = aPost({ status: 'declined', said: { at, text: 'Too costly.' } });
		await bringOne(one);
		expect(await stepsOf(one)).toMatchObject([
			{ status: 'declined', text: 'Too costly.', createdAt: new Date(at), personId: null }
		]);
		const released = aPost({ status: 'released', said: { at, text: '' } });
		await bringOne(released);
		expect(await stepsOf(released)).toMatchObject([{ status: 'released', releasedIn: null }]);
	});

	it('has no step while nobody looked at it', async () => {
		const one = aPost();
		await bringOne(one);
		expect(await stepsOf(one)).toEqual([]);
	});

	it('that cannot be read stays out, and the others come', async () => {
		const [good, bad] = [aPost(), aPost({ status: 'declined' })];
		expect(await bring([bad, null, good])).toEqual([
			{ is: 'refused', why: 'no-reason' },
			{ is: 'refused', why: 'unreadable' },
			{ is: 'new', lacks: [] }
		]);
		expect(await find(bad)).toBeUndefined();
	});

	it('that the database refuses takes nothing with it', async () => {
		const said = vi.spyOn(console, 'error').mockImplementation(() => {});
		await db.execute(
			sql`alter table ${comment} add constraint no_storm check (body <> 'A storm.')`
		);
		const [bad, good] = [aPost({ comments: [aComment({ body: 'A storm.' })] }), aPost()];
		expect(await bring([bad, good])).toEqual([
			{ is: 'refused', why: 'failed' },
			{ is: 'new', lacks: [] }
		]);
		expect(await find(bad)).toBeUndefined();
		await db.execute(sql`alter table ${comment} drop constraint no_storm`);
		expect(said).toHaveBeenCalledOnce();
		said.mockRestore();
	});
});

it('the same part sent twice changes nothing', async () => {
	const posts = [
		aPost({ status: 'planned', comments: [aComment(), aComment()] }),
		aPost({ status: 'declined', said: { at: '2026-11-02T10:00:00.000Z', text: 'No.' } }),
		aPost({ source: 'github', kind: 'problem', steps: 'Look.', viewer: 'Aurora 0.9', why: '' })
	];
	const everything = () =>
		Promise.all([post, comment, postStep, issue].map((table) => db.select().from(table)));
	await bring(posts);
	const before = await everything();
	expect(await bring(posts, later(5 * HOUR))).toEqual(posts.map(() => ({ is: 'same', lacks: [] })));
	expect(await everything()).toEqual(before);
});

describe('a post that is already here', () => {
	it('gets the new comments, and what changed in the others', async () => {
		const [first, second, third] = [aComment(), aComment(), aComment()];
		const one = aPost({ comments: [first, second] });
		await bringOne(one);
		const next = { ...one, comments: [first, { ...second, body: 'Or not.' }, third] };
		expect(await bringOne(next)).toEqual({ is: 'changed', lacks: [] });
		const its = await commentsOn((await find(one)).id);
		expect(its.map(({ body }) => body)).toEqual([first.body, 'Or not.', third.body]);
	});

	it('does not get back a comment that was removed here, not even much later', async () => {
		const gone = aComment({ body: 'Something rude' });
		const one = aPost({ comments: [gone] });
		await bringOne(one);
		const { id } = await find(one);
		await db.update(comment).set({ removedAt: NOW }).where(eq(comment.postId, id));
		expect(await bringOne(one)).toEqual({ is: 'same', lacks: [] });
		// Its text is erased after a while. Its number stays, so that it does not come back.
		const late = later(REMOVED_LASTS + HOUR);
		await eraseRemovedComments(db, late);
		expect(await bringOne(one, late)).toEqual({ is: 'same', lacks: [] });
		expect(await commentsOn(id)).toMatchObject([{ body: '', removedAt: NOW, sourceAccount: null }]);
	});

	it('does not get back what someone removed before they deleted their account', async () => {
		const resident = await newPerson(db);
		const one = aPost({ comments: [aComment({ body: 'Mine.' })] });
		await bringOne(one);
		const { id } = await find(one);
		const theirs = { authorId: resident.id, removedAt: NOW };
		await db.update(comment).set(theirs).where(eq(comment.postId, id));
		await deleteAccount(db, resident.id, NOW);
		await bringOne(one, later(HOUR));
		expect(await commentsOn(id)).toMatchObject([{ body: '', authorId: null }]);
	});

	it('follows the votes', async () => {
		const one = aPost({ votes: 4 });
		await bringOne(one);
		expect(await bringOne({ ...one, votes: 9 })).toEqual({ is: 'changed', lacks: [] });
		expect(await votesOf(one)).toBe(9);
		await bringOne({ ...one, votes: 2 });
		expect(await votesOf(one)).toBe(2);
	});

	it('follows the text, and the words for the search with it', async () => {
		const one = aPost();
		await bringOne(one);
		const next = { ...one, title: 'A narwhal', kind: 'problem' as const };
		expect(await bringOne(next)).toEqual({ is: 'changed', lacks: [] });
		expect(await find(one)).toMatchObject({ title: 'A narwhal', kind: 'problem', editedAt: null });
		expect(await search('problems', 'narwhal')).toEqual(['A narwhal']);
		expect((await find(one)).titleWords).toEqual(['narwhal']);
	});

	it('keeps its text once someone changed it here, or its author got it back', async () => {
		const resident = await newPerson(db);
		for (const here of [{ editedAt: NOW }, { authorId: resident.id }]) {
			const one = aPost({ votes: 0 });
			await bringOne(one);
			await db
				.update(post)
				.set({ title: 'Theirs', ...here })
				.where(eq(post.sourceNumber, one.number));
			await bringOne({ ...one, title: 'From the board' });
			expect((await find(one)).title).toBe('Theirs');
		}
	});

	it('does not count the author twice once they got it back', async () => {
		const resident = await newPerson(db);
		const one = aPost({ votes: 4 });
		await bringOne(one);
		const { id } = await find(one);
		await db.update(post).set({ sourceAccount: 4242 }).where(eq(post.id, id));
		await db.transaction((step) => giveBackWritten(step, resident.id, 4242, NOW));
		expect(await votesOf(one)).toBe(3);
		expect(await bringOne(one)).toEqual({ is: 'same', lacks: [] });
		await bringOne({ ...one, votes: 6 });
		expect(await votesOf(one)).toBe(5);
	});
});

it('goes back to its author at once, when they linked their GitHub account before', async () => {
	const [linked, other] = [await newPerson(db), 515_151];
	const account = 414_141;
	await db
		.insert(githubAccount)
		.values({ personId: linked.id, githubId: account, login: 'made-up' });
	const [theirs, mine] = [aComment({ account }), aComment({ account: other })];
	const one = aPost({ account, votes: 4 });
	const talked = aPost({ account: other, comments: [theirs, mine] });
	await bring([one, talked]);
	expect(await find(one)).toMatchObject({ authorId: linked.id, sourceAccount: null, oldVotes: 3 });
	const { id, authorId } = await find(talked);
	expect(authorId).toBeNull();
	expect(await commentsOn(id)).toMatchObject([
		{ authorId: linked.id, sourceAccount: null },
		{ authorId: null, sourceAccount: other }
	]);
	// The same part again, then a comment they wrote there meanwhile.
	expect((await bring([one, talked])).map(({ is }) => is)).toEqual(['same', 'same']);
	const next = aComment({ account });
	await bringOne({ ...talked, comments: [theirs, mine, next] });
	expect((await commentsOn(id))[2]).toMatchObject({ authorId: linked.id });
	expect(await readBell(db, linked.id)).toEqual([]);
});

describe('its status', () => {
	const at = '2026-11-02T10:00:00.000Z';

	it('follows the folder, with what the team said', async () => {
		const one = aPost();
		await bringOne(one);
		const planned = { ...one, status: 'planned' as const, said: { at, text: 'Soon.' } };
		await bringOne(planned);
		expect(await stepsOf(one)).toMatchObject([{ status: 'planned', text: 'Soon.' }]);
		await bringOne({ ...planned, status: 'released' });
		expect((await find(one)).status).toBe('released');
		expect(await stepsOf(one)).toMatchObject([{ status: 'released', text: 'Soon.' }]);
		await bringOne(one);
		expect((await find(one)).status).toBe('new');
		expect(await stepsOf(one)).toEqual([]);
	});

	it('stays once someone of the team moved it here', async () => {
		const one = aPost({ status: 'planned' });
		await bringOne(one);
		const { id } = await find(one);
		await moveTo(db, 'ideas', id, founder, { from: 'planned', to: 'declined', why: 'No.' });
		expect(await bringOne({ ...one, status: 'released' })).toEqual({ is: 'same', lacks: [] });
		expect((await find(one)).status).toBe('declined');
	});

	it('stays once GitHub moved it', async () => {
		const one = aPost({ status: 'planned' });
		await bringOne(one);
		const { id } = await find(one);
		await db.insert(postStep).values({ postId: id, status: 'review', byGitHub: true });
		await db.update(post).set({ status: 'review' }).where(eq(post.id, id));
		await bringOne({ ...one, status: 'working' });
		expect((await find(one)).status).toBe('review');
	});
});

describe('what the team did with it here stays', () => {
	it('hidden', async () => {
		const one = aPost();
		await bringOne(one);
		const { id } = await find(one);
		await setPostHidden(db, founder, 'ideas', id, true);
		await bringOne({ ...one, title: 'Another title', comments: [aComment()] });
		expect(await find(one)).toMatchObject({ hidden: 'rejected', title: 'Another title' });
	});

	it('merged: the new comments and votes go where it is now, and come back with it', async () => {
		const [goes, stays, last] = [aPost({ votes: 4 }), aPost({ votes: 10 }), aPost({ votes: 1 })];
		await bring([goes, stays, last]);
		const [from, into, end] = [await find(goes), await find(stays), await find(last)];
		await mergePosts(db, founder, from.id, into.id, NOW);
		const done = await mergePosts(db, founder, into.id, end.id, NOW);
		// Each one has the votes of those that were merged into it.
		expect([await votesOf(goes), await votesOf(stays), await votesOf(last)]).toEqual([4, 14, 15]);

		const fresh = aComment({ body: 'Said there meanwhile.' });
		const next = { ...goes, votes: 6, title: 'Not any more', comments: [fresh] };
		expect(await bringOne(next)).toEqual({ is: 'changed', lacks: [] });
		expect([await votesOf(goes), await votesOf(stays), await votesOf(last)]).toEqual([6, 16, 17]);
		expect(await find(goes)).toMatchObject({ hidden: 'merged', title: goes.title });
		expect(await commentsOn(end.id)).toContainEqual(
			expect.objectContaining({ body: fresh.body, cameFrom: from.id })
		);
		expect(await bringOne(next)).toEqual({ is: 'same', lacks: [] });

		// The one in the middle follows with its own votes only.
		await bringOne({ ...stays, votes: 11 });
		expect([await votesOf(goes), await votesOf(stays), await votesOf(last)]).toEqual([6, 17, 18]);
		await undoDecision(db, founder, done!.id, NOW);
		expect([await votesOf(goes), await votesOf(stays), await votesOf(last)]).toEqual([6, 17, 1]);
		expect(await commentsOn(end.id)).toEqual([]);
	});
});

it('gives no news to anybody, and its line in the log is one for the whole import', async () => {
	const resident = await newPerson(db);
	const at = later(20 * HOUR);
	const one = aPost({ status: 'planned' });
	await bring([one, aPost(), aPost({ comments: [aComment()] })], at);
	const { id } = await find(one);
	await setVote(db, 'ideas', id, resident.id, true);
	await bring(
		[{ ...one, status: 'released', comments: [aComment()] }, aPost()],
		later(20 * HOUR + 60_000)
	);
	expect(await readBell(db, resident.id)).toEqual([]);
	const { rows } = await readActivity(db, 1);
	expect(rows).toMatchObject([{ deed: { is: 'import', did: 'brought', count: 4, changed: 1 } }]);
	const { rows: all } = await readActivity(db, 500);
	expect(all.filter(({ deed }) => 'post' in deed && deed.post.id === id)).toEqual([]);
	// The next day, it is another import.
	await bring([aPost()], later(44 * HOUR));
	expect((await readActivity(db, 2)).rows.map(({ deed }) => deed)).toMatchObject([
		{ count: 1 },
		{ count: 4 }
	]);
});

it('nothing comes while the hub is open', async () => {
	await closeHub(db, false);
	const one = aPost();
	expect(await bringPosts(db, founder, { project: PROJECT, posts: [one] })).toBeUndefined();
	expect(await find(one)).toBeUndefined();
});

describe('the issue of a post from GitHub', () => {
	const asked: Asked[] = [];
	const means: Means = {
		key: randomBytes(32),
		site: 'https://hub.example',
		isTest: true,
		out: (host, one) => {
			asked.push(one);
			return pretendGitHub(host, one);
		}
	};
	const issueOf = async (one: BroughtPost) => {
		const [found] = await db
			.select()
			.from(issue)
			.where(eq(issue.postId, (await find(one)).id));
		return found;
	};
	const fromGitHub = (more: Partial<BroughtPost> = {}) =>
		aPost({ source: 'github', kind: 'problem', ...more });

	it('is not linked while the hub is not connected to that project', async () => {
		const one = fromGitHub();
		expect(await bringOne(one)).toMatchObject({ is: 'new' });
		expect(await issueOf(one)).toBeUndefined();
	});

	describe('on a hub that is connected to it', () => {
		beforeAll(async () => {
			vi.spyOn(console, 'log').mockImplementation(() => {});
			await keepApp(db, means, 'word');
			await findPlace(db, (await readConnection(db, means))!, founder);
		});
		afterAll(() => {
			vi.restoreAllMocks();
		});

		it('is linked, with nothing to write there', async () => {
			const one = fromGitHub();
			await bringOne(one);
			expect(await issueOf(one)).toMatchObject({
				project: PROJECT,
				number: one.number,
				made: false,
				wanted: null,
				personId: null
			});
		});

		it('is linked to a post that came before the hub was connected', async () => {
			const one = fromGitHub();
			await bring([one], NOW, 'Aurora-Viewer/Another');
			expect(await issueOf(one)).toBeUndefined();
			expect(await bringOne(one)).toMatchObject({ is: 'changed' });
			expect(await issueOf(one)).toBeDefined();
		});

		it('stays with the post that has it already', async () => {
			const one = fromGitHub();
			const other = aPost();
			await bringOne(other);
			const { id } = await find(other);
			await db
				.insert(issue)
				.values({ postId: id, project: PROJECT, number: one.number, made: false });
			expect(await bringOne(one)).toMatchObject({ is: 'new' });
			expect(await issueOf(one)).toBeUndefined();
			expect(await issueOf(other)).toBeDefined();
		});

		it('gives the post to who has it there, and tells nobody', async () => {
			const developer = await newPerson(db, 'developer');
			const account = { id: 40_404, login: 'zinnia-codes' };
			pretendAccounts.set(account.id, account.login);
			await db
				.insert(githubAccount)
				.values({ personId: developer.id, githubId: account.id, login: account.login });
			const one = fromGitHub({ status: 'working' });
			const { number, title } = one;
			const there = { number, title, body: '', state: 'open', comments: [], assignees: [account] };
			pretendIssues.set(number, there);
			const follow = () => followGitHub(db, means);
			const news = () => readBell(db, developer.id);
			// The issue moved for the last time before all this.
			await pretendGitHub('api.github.com', {
				method: 'POST',
				path: '/graphql',
				body: JSON.stringify({ query: `i1: issue(number: ${String(number)})` })
			});

			const soon = new Date(Date.now() + 5000);
			await bringOne(one, soon);
			const { id } = await find(one);
			const log = async () => (await readActivity(db, 50)).rows.length;
			const before = await log();
			asked.length = 0;
			await follow();
			await tellGitHub(db, means);
			expect((await readHolder(db, id))?.id).toBe(developer.id);
			expect(await news()).toEqual([]);
			expect(await log()).toBe(before);
			expect(await stepsOf(one)).toHaveLength(1);
			// Only questions.
			const written = asked.filter(({ method, path }) => method !== 'GET' && path !== '/graphql');
			expect(written.filter(({ path }) => !path.endsWith('/access_tokens'))).toEqual([]);

			// What someone gives them from then on is news.
			there.assignees = [];
			await follow();
			await db
				.update(issue)
				.set({ createdAt: new Date(0) })
				.where(eq(issue.postId, id));
			await db.update(githubAccount).set({ createdAt: new Date(0) });
			there.assignees = [account];
			await follow();
			expect((await news()).map((row) => row.news)).toEqual([[{ what: 'assigned' }]]);
			expect(await db.$count(work, eq(work.postId, id))).toBe(3);
		});

		it('leaves the epics alone', async () => {
			const before = [await db.$count(epic), await db.$count(epicItem)];
			await bringOne(fromGitHub());
			expect([await db.$count(epic), await db.$count(epicItem)]).toEqual(before);
		});

		it('is not looked for on Fider', async () => {
			const one = aPost({ kind: 'problem' });
			await bringOne(one);
			expect(await issueOf(one)).toBeUndefined();
		});
	});
});
