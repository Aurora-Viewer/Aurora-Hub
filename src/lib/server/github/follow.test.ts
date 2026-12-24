import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Status } from '../../board.ts';
import { rightsOf } from '../../roles.ts';
import { readActivity } from '../activity.ts';
import { readBell } from '../bell.ts';
import type { Database } from '../db/index.ts';
import { issue, person, post, vote } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { moveTo, readSteps, startWork } from '../steps.ts';
import type { Asked } from '../way-out.ts';
import { findPlace, keepApp, readConnection, type Means } from './connection.ts';
import { followGitHub, followWhatMoved, stageOf } from './follow.ts';
import { tellGitHub } from './tell.ts';
import { pretendGitHub, pretendIssues, pretendReleases } from './pretend.ts';

let db: Database;
let founder: { id: string; rights: ReturnType<typeof rightsOf> };
let voter: string;
/** An idea of its own for each test, with its issue. */
let id: number;

const project = 'Aurora-Viewer/Made-Up';
const asked: Asked[] = [];
let instead: ((asked: Asked) => ReturnType<typeof pretendGitHub> | undefined) | undefined;
const means: Means = {
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true,
	out: (host, one) => {
		asked.push(one);
		return instead?.(one) ?? pretendGitHub(host, one);
	}
};

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	db = await openForTests();
	const made = await db
		.insert(person)
		.values([
			{ username: 'founder.test', role: 'founder' },
			{ username: 'voter.test', role: 'resident' }
		])
		.returning({ id: person.id });
	founder = { id: made[0]!.id, rights: rightsOf('founder') };
	voter = made[1]!.id;
	await keepApp(db, means, 'word');
	await findPlace(db, (await readConnection(db, means))!, founder);
}, 60_000);

beforeEach(async () => {
	instead = undefined;
	pretendReleases.length = 0;
	await db.delete(post);
	const [made] = await db
		.insert(post)
		.values({ kind: 'idea', title: 'Zebra crossing', body: 'x' })
		.returning({ id: post.id });
	id = made!.id;
	await db.insert(vote).values({ postId: id, personId: voter });
	await startWork(db, 'ideas', id, founder, { project });
	await tellGitHub(db, means);
	asked.length = 0;
});

const there = async () => {
	const [had] = await db.select().from(issue).where(eq(issue.postId, id));
	return pretendIssues.get(had?.number ?? 0)!;
};
const follow = () => followGitHub(db, means);
const says = async () =>
	(await readSteps(db, id)).map((step) => step.mark ?? step.status ?? step.text);
const status = async () =>
	(await db.query.post.findFirst({ where: (one, { eq }) => eq(one.id, id) }))?.status;
const byHand = (from: Status, to: Status) => moveTo(db, 'ideas', id, founder, { from, to });

const open = (reviewDecision: string | null = null) => ({
	state: 'OPEN',
	reviewDecision,
	mergedAt: null,
	mergeCommit: null
});
const merged = (oid: string, mergedAt = '2026-06-15T12:00:00Z') => ({
	state: 'MERGED',
	reviewDecision: 'APPROVED',
	mergedAt,
	mergeCommit: { oid }
});
const release = (tag_name: string, day: number, has: string[], prerelease = false) =>
	pretendReleases.push({
		tag_name,
		draft: false,
		prerelease,
		published_at: `2026-06-${String(day)}T12:00:00Z`,
		has
	});
const close = async (reason = 'completed', pulls: object[] = [merged('abc')]) =>
	Object.assign(await there(), { state: 'closed', state_reason: reason, pulls });

describe('the work on GitHub', () => {
	it('moves the post from the first change to the release', async () => {
		const one = await there();
		await follow();
		expect(await says()).toEqual(['planned']);

		one.pulls = [open()];
		await follow();
		expect(await says()).toEqual(['planned', 'working']);

		one.pulls = [open('APPROVED')];
		await follow();
		await follow();
		expect(await says()).toEqual(['planned', 'working', 'approved']);

		await close();
		await follow();
		expect(await says()).toEqual(['planned', 'working', 'approved', 'fixed']);

		// From before, from after, and one that does not have it.
		release('v0.9.1', 10, ['abc']);
		release('v0.9.2-beta.1', 16, []);
		release('v0.9.2-beta.2', 17, ['abc'], true);
		release('v0.9.2-beta.3', 18, ['abc'], true);
		await follow();
		expect((await says()).slice(3)).toEqual(['fixed', 'beta']);
		expect(await status()).toBe('fixed');

		release('v0.9.2', 20, ['abc']);
		release('v0.9.3', 21, ['abc']);
		await follow();
		expect((await says()).slice(4)).toEqual(['beta', 'released']);
		expect((await readSteps(db, id)).at(-1)).toMatchObject({ releasedIn: '0.9.2', mine: false });
	});

	it('is told to whoever follows, without the small steps', async () => {
		(await there()).pulls = [open('APPROVED')];
		await follow();
		const [row] = await readBell(db, voter);
		expect(row?.news).toEqual([expect.objectContaining({ what: 'status', status: 'working' })]);
		await close();
		release('v0.9.2-beta.1', 17, ['abc'], true);
		await follow();
		const [now] = await readBell(db, voter);
		expect(now?.news).toEqual([
			expect.objectContaining({ what: 'status', status: 'fixed' }),
			{ what: 'beta' }
		]);
	});

	it('is in the activity log under the name of GitHub', async () => {
		(await there()).pulls = [open('APPROVED')];
		await follow();
		const { rows } = await readActivity(db, 10);
		expect(rows.filter(({ who }) => who === 'GitHub').map(({ deed }) => deed.is)).toEqual([
			'status'
		]);
	});

	it('starts when someone holds the issue', async () => {
		(await there()).assigned = 1;
		await follow();
		expect(await status()).toBe('working');
	});

	it('is checked again when it changed after that', async () => {
		const one = await there();
		one.pulls = [open('APPROVED')];
		await follow();
		one.pulls = [open('CHANGES_REQUESTED')];
		await follow();
		expect(await says()).toEqual(['planned', 'working']);
	});

	it('goes back when the issue is opened again', async () => {
		await close();
		await follow();
		Object.assign(await there(), { state: 'open', pulls: [merged('abc'), open()] });
		await follow();
		expect(await says()).toEqual(['planned', 'fixed', 'working']);
		await close('completed', [merged('abc'), merged('def', '2026-06-18T12:00:00Z')]);
		release('v0.9.2', 17, ['abc']);
		release('v0.9.3', 19, ['abc', 'def']);
		await follow();
		expect((await readSteps(db, id)).at(-1)).toMatchObject({ releasedIn: '0.9.3' });
	});
});

describe('what the team did by hand', () => {
	it('stays, until something moves on GitHub', async () => {
		(await there()).pulls = [open()];
		await follow();
		await byHand('working', 'planned');
		await follow();
		expect(await status()).toBe('planned');
		await close();
		await follow();
		expect(await status()).toBe('fixed');
	});

	it('is not said twice', async () => {
		await byHand('planned', 'fixed');
		await close();
		await follow();
		expect(await says()).toEqual(['planned', 'fixed']);
	});

	it('goes before what GitHub says: "Not planned" is not moved', async () => {
		await moveTo(db, 'ideas', id, founder, { from: 'planned', to: 'declined', why: 'No.' });
		(await there()).pulls = [open()];
		// GitHub does not know yet.
		await follow();
		await tellGitHub(db, means);
		await follow();
		expect(await status()).toBe('declined');
	});
});

describe('an issue closed without being done', () => {
	it('leaves the post as it is: a person has to say why', async () => {
		await close('not_planned', []);
		await follow();
		expect(await says()).toEqual(['planned']);
		const [had] = await db.select().from(issue).where(eq(issue.postId, id));
		expect(had).toMatchObject({ stage: 'dropped', open: false });
	});

	it('is not one that is closed as done', () => {
		const seen = {
			updatedAt: '2026-06-15T12:00:00Z',
			assignees: { totalCount: 0, nodes: [] },
			labels: { nodes: [] },
			closedByPullRequestsReferences: { nodes: [] }
		};
		const stage = (stateReason: string | null) =>
			stageOf({ ...seen, state: 'CLOSED', stateReason });
		expect([null, 'COMPLETED', 'NOT_PLANNED', 'DUPLICATE'].map(stage)).toEqual([
			'done',
			'done',
			'dropped',
			'dropped'
		]);
	});
});

describe('GitHub', () => {
	it('is asked once for many issues, and never about releases for nothing', async () => {
		await follow();
		expect(asked.map(({ path }) => path)).toEqual(
			[expect.stringContaining('access_tokens'), '/graphql'].slice(asked.length === 1 ? 1 : 0)
		);
	});

	it('is not asked twice about the same release', async () => {
		await close();
		release('v0.9.2', 17, []);
		await follow();
		asked.length = 0;
		await follow();
		expect(asked.filter(({ path }) => path.includes('/compare/'))).toEqual([]);
	});

	it('can have lost an issue, or answer nothing', async () => {
		const { number } = await there();
		pretendIssues.delete(number);
		await follow();
		expect(await says()).toEqual(['planned']);
		instead = ({ path }) =>
			path === '/graphql'
				? Promise.resolve({
						status: 200,
						headers: {},
						text: '{"errors":[{"message":"API rate limit exceeded"}]}'
					})
				: undefined;
		await expect(follow()).rejects.toThrow('rate limit');
	});

	it('says most of the time what the hub has already, and nothing is written', async () => {
		const some = { labels: ['fix', 'needs-triage'], assignees: [{ id: 4, login: 'someone' }] };
		Object.assign(await there(), some);
		await follow();
		const written = vi.spyOn(db, 'transaction');
		await follow();
		expect(written).not.toHaveBeenCalled();
		(await there()).labels = ['needs-triage'];
		await follow();
		expect(written).toHaveBeenCalledOnce();
		written.mockRestore();
	});
});

// GitHub counts what it is asked: 50 issues are two points, and it gives 5,000 an hour.
describe('a look at what moved', () => {
	const quick = () => followWhatMoved(db, means);
	const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);
	const isLately = ({ body }: Asked) => !!body?.includes('closingIssuesReferences');
	/** What GitHub was asked since the last time: how many questions, and which issues in detail. */
	const cost = () => {
		const bodies = asked.flatMap(({ path, body }) => (path === '/graphql' && body ? [body] : []));
		asked.length = 0;
		const issues = bodies.flatMap((body) => [...body.matchAll(/ issue\(number: (\d+)\)/g)]);
		return { questions: bodies.length, issues: issues.map(([, number]) => Number(number)) };
	};
	/** So much else moves there that neither list has the issues of these tests. */
	const elsewhere = (one: Asked) => {
		const none = { issues: { nodes: [] }, pullRequests: { nodes: [] } };
		const text = JSON.stringify({ data: { repository: none } });
		return isLately(one) ? Promise.resolve({ status: 200, headers: {}, text }) : undefined;
	};
	const ideaWith = async (number: number) => {
		pretendIssues.set(number, { ...pretendIssues.get(7)!, number });
		const [made] = await db
			.insert(post)
			.values({ kind: 'idea', title: `Idea ${String(number)}`, body: 'x' })
			.returning({ id: post.id });
		await startWork(db, 'ideas', made!.id, founder, { project, number });
		return made!.id;
	};

	beforeEach(() => vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] }));
	afterEach(() => vi.useRealTimers());

	it('asks about nothing else, however many posts have an issue', async () => {
		for (let number = 2001; number <= 2070; number += 1) await ideaWith(number);
		await follow();
		expect(cost()).toMatchObject({ questions: 2 });
		// They came just now, and the hub never saw when they moved: it asks about them all.
		await quick();
		wait(5);
		await quick();
		cost();
		wait(5);
		await quick();
		expect(cost()).toEqual({ questions: 1, issues: [] });
		pretendIssues.get(2042)!.labels = ['fix'];
		await quick();
		expect(cost()).toEqual({ questions: 2, issues: [2042] });
		await follow();
		expect(cost().issues).toHaveLength(71);
	});

	it('sees an approval, which does not move the issue itself', async () => {
		const one = await there();
		one.pulls = [open()];
		await quick();
		wait(5);
		await quick();
		cost();
		one.pulls = [open('APPROVED')];
		await quick();
		expect(cost()).toEqual({ questions: 2, issues: [one.number] });
		expect(await says()).toEqual(['planned', 'working', 'approved']);
	});

	it('looks again at what moved just now: it can move twice in the same second', async () => {
		const one = await there();
		one.pulls = [open()];
		await quick();
		expect(await status()).toBe('working');
		one.pulls = [open('APPROVED')];
		await quick();
		expect(await says()).toEqual(['planned', 'working', 'approved']);
	});

	it('looks at an issue that was just linked, or opened again by the hub', async () => {
		instead = elsewhere;
		await follow();
		const linked = await ideaWith(2100);
		pretendIssues.get(2100)!.pulls = [open()];
		cost();
		await quick();
		expect(cost()).toEqual({ questions: 2, issues: [2100] });
		const [step] = (await readSteps(db, linked)).slice(-1);
		expect(step?.status).toBe('working');

		await moveTo(db, 'ideas', id, founder, { from: 'planned', to: 'declined', why: 'No.' });
		await tellGitHub(db, means);
		await moveTo(db, 'ideas', id, founder, { from: 'declined', to: 'review' });
		await startWork(db, 'ideas', id, founder, { project });
		await tellGitHub(db, means);
		cost();
		await quick();
		expect(cost().issues).toEqual([(await there()).number]);
	});

	it('is done again when GitHub did not answer', async () => {
		await quick();
		wait(5);
		await quick();
		(await there()).pulls = [open()];
		wait(5);
		for (const fails of [isLately, (one: Asked) => !isLately(one)]) {
			instead = (one) =>
				one.path === '/graphql' && fails(one)
					? Promise.resolve({ status: 502, headers: {}, text: '' })
					: undefined;
			await expect(quick()).rejects.toThrow('502');
			expect(await status()).toBe('planned');
		}
		instead = undefined;
		await quick();
		expect(await status()).toBe('working');
	});

	it('leaves what is in neither list to the look at everything', async () => {
		await follow();
		instead = elsewhere;
		(await there()).pulls = [open()];
		await quick();
		expect(await status()).toBe('planned');
		await follow();
		expect(await status()).toBe('working');
	});
});
