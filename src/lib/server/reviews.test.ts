import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rightsOf, type Role } from '../roles.ts';
import { readWholeBell } from './bell.ts';
import type { Database } from './db/index.ts';
import { githubAccount, person, pull, reviewRequest } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { linkAccount } from './github/account.ts';
import {
	findPlace,
	keepApp,
	readConnection,
	type Connection,
	type Means
} from './github/connection.ts';
import { followGitHub, followWhatMoved } from './github/follow.ts';
import { dropPasses, hasPass, unlinkAccount } from './github/pass.ts';
import {
	pretendAccounts,
	pretendGitHub,
	pretendPull,
	pretendPulls,
	pretendReleases
} from './github/pretend.ts';
import {
	answerReview,
	askReview,
	cancelReview,
	collectPulls,
	countReviews,
	markPullsRead,
	readMyPulls,
	readPullNews,
	readReviews
} from './reviews.ts';
import type { Asked } from './way-out.ts';

// Pull requests, from GitHub to the hub, then what the team answers, back to GitHub.

let db: Database;
let connection: Connection;
interface Someone {
	id: string;
	username: string;
	role: Role;
	rights: ReturnType<typeof rightsOf>;
}
const people = {} as Record<'founder' | 'manager' | 'milo' | 'nova', Someone>;
let asked: (Asked & { host: string })[] = [];
/** What GitHub answers instead, to the next thing that fits. */
let instead: { fits: RegExp; status: number } | undefined;
const means: Means = {
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true,
	out: (host, one) => {
		asked.push({ host, ...one });
		if (instead?.fits.test(`${one.method} ${one.path}`)) {
			const { status } = instead;
			instead = undefined;
			return Promise.resolve({ status, headers: {}, text: '{"message":"No"}' });
		}
		return pretendGitHub(host, one);
	}
};
const link = (who: keyof typeof people) =>
	linkAccount(db, means, connection.keys, people[who].id, {
		code: `${who}.test`,
		verifier: 'made up',
		reviews: people[who].rights.includes('answer-reviews')
	});
const follow = (now?: Date) => followGitHub(db, means, now && (() => now));
const numberOf = (who: string) =>
	[...pretendAccounts].find(([, name]) => name === `${who}-test`)![0];
const theirs = async (who: keyof typeof people) => readMyPulls(db, people[who].id);
const step = async (number: number) =>
	(await theirs('nova')).find((one) => one.number === number)?.step;
const ask = (number: number, message = '') => askReview(db, people.nova.id, number, message);
const answer = (
	who: keyof typeof people,
	number: number,
	some: Partial<Parameters<typeof answerReview>[3]> = {}
) =>
	answerReview(db, means, people[who], {
		number,
		what: 'approved',
		text: '',
		head: pretendPulls.get(number)!.head,
		isRead: true,
		...some
	});
const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	vi.spyOn(console, 'error').mockImplementation(() => {});
	db = await openForTests();
	const roles = { founder: 'founder', manager: 'manager', milo: 'developer', nova: 'resident' };
	for (const [name, role] of Object.entries(roles) as [keyof typeof people, Role][]) {
		const [one] = await db
			.insert(person)
			.values({ username: `${name}.test`, role })
			.returning({ id: person.id });
		people[name] = { id: one!.id, username: `${name}.test`, role, rights: rightsOf(role) };
	}
	await keepApp(db, means, 'word');
	await findPlace(db, (await readConnection(db, means))!, people.founder);
	connection = (await readConnection(db, means))!;
	for (const who of ['founder', 'manager', 'milo', 'nova'] as const) await link(who);
}, 60_000);

beforeEach(async () => {
	pretendPulls.clear();
	pretendReleases.length = 0;
	await db.delete(pull);
	await db.delete(githubAccount);
	await link('founder');
	await link('manager');
	await link('nova');
	asked = [];
	instead = undefined;
});

describe('pull requests on the hub', () => {
	it('are those of the people who linked their account', async () => {
		const by = numberOf('nova');
		const mine = pretendPull(by);
		pretendPull(numberOf('milo'));
		pretendPull(4);
		await follow();
		expect(await db.$count(pull)).toBe(1);
		expect(await theirs('nova')).toMatchObject([
			{
				number: mine.number,
				title: 'Keep the camera where it was after a teleport',
				address: `https://github.com/Aurora-Viewer/Made-Up/pull/${String(mine.number)}`,
				step: 'ready',
				locked: false,
				labels: ['fix']
			}
		]);
		// Someone who links theirs gets them at the next look; who unlinks, takes them away.
		await link('milo');
		await follow();
		expect(await theirs('milo')).toHaveLength(1);
		await unlinkAccount(db, means, people.milo.id);
		expect(await db.$count(pull)).toBe(1);
	});

	it('are as they are on GitHub, until a month after their end', async () => {
		const one = pretendPull(numberOf('nova'));
		const check = (conclusion: string | null, isRequired = true) =>
			({ __typename: 'CheckRun', conclusion, isRequired }) as const;
		const is = async (some: Partial<typeof one>) => {
			Object.assign(one, some);
			await follow();
			return step(one.number);
		};
		expect(await is({ checks: [check('SUCCESS'), check('FAILURE', false)] })).toBe('ready');
		expect(await is({ checks: [check('SUCCESS'), check('FAILURE'), check(null)] })).toBe('checks');
		expect((await theirs('nova'))[0]).toMatchObject({ checks: 'failed' });
		expect(await is({ checks: [check('ACTION_REQUIRED')] })).toBe('ready');
		expect((await theirs('nova'))[0]).toMatchObject({ checks: 'running' });
		expect(await is({ mergeable: 'CONFLICTING' })).toBe('conflict');
		// GitHub does not know yet: it is as it was.
		expect(await is({ mergeable: 'UNKNOWN' })).toBe('conflict');
		expect(await is({ mergeable: 'MERGEABLE', labels: ['on-hold'] })).toBe('hold');
		expect(await is({ labels: [], draft: true })).toBe('draft');
		expect(await is({ draft: false, queued: true })).toBe('queued');
		expect(await is({ state: 'MERGED', endedAt: new Date().toISOString() })).toBe('merged');
		await follow(later(29 * 24 * 60));
		expect(await db.$count(pull)).toBe(1);
		await follow(later(31 * 24 * 60));
		expect(await db.$count(pull)).toBe(0);
	});

	it('are asked about again only when something is new', async () => {
		const by = numberOf('nova');
		const all = Array.from({ length: 30 }, () => pretendPull(by));
		const [one, other] = all as [(typeof all)[number], (typeof all)[number]];
		let minutes = 0;
		/** Those asked about in detail, at a look some minutes later. */
		const quick = async () => {
			asked = [];
			minutes += 5;
			await followWhatMoved(db, means, () => later(minutes));
			const bodies = asked.map(({ body }) => body ?? '').join();
			return [...bodies.matchAll(/ pullRequest\(number: (\d+)\)/g)].map(([, of]) => Number(of));
		};
		expect(await quick()).toHaveLength(30);
		expect(await quick()).toEqual([]);
		// The list of the open ones, and nothing else.
		expect(asked.filter(({ path }) => path === '/graphql')).toHaveLength(1);

		// GitHub does not say that they moved.
		one.checks = [{ __typename: 'CheckRun', conclusion: null, isRequired: true }];
		one.queued = true;
		other.mergeable = 'CONFLICTING';
		expect(await quick()).toEqual([one.number, other.number]);
		one.queued = false;
		expect(await quick()).toEqual([one.number]);
		expect(await quick()).toEqual([one.number]);
		one.checks = [{ __typename: 'CheckRun', conclusion: 'SUCCESS', isRequired: true }];
		expect(await quick()).toEqual([one.number]);
		expect(await step(one.number)).toBe('ready');
		expect(await quick()).toEqual([]);

		Object.assign(one, { state: 'MERGED', endedAt: new Date().toISOString() });
		expect(await quick()).toEqual([one.number]);
		expect(await step(one.number)).toBe('merged');
	});

	it('are for the founders when they touch some files', async () => {
		const by = numberOf('nova');
		const files = ['README.md', '.github/workflows/build.yml'];
		const one = pretendPull(by, { files });
		const other = pretendPull(by, { files: ['README.md'] });
		await follow();
		const locked = async () =>
			(await theirs('nova')).filter((pull) => pull.locked).map(({ number }) => number);
		expect(await locked()).toEqual([one.number]);
		// GitHub is asked again only once something changed.
		const looks = () => asked.filter(({ path }) => path.includes('/files?')).length;
		expect(looks()).toBe(2);
		await follow();
		expect(looks()).toBe(2);
		Object.assign(other, { files, head: 'next' });
		await follow();
		expect(looks()).toBe(3);
		expect(await locked()).toEqual([other.number, one.number]);
		// Past what fits in one page too.
		const many = Array.from({ length: 150 }, (_, index) => `src/${String(index)}.rs`);
		const long = pretendPull(by, { files: [...many, 'LICENSE'] });
		await follow();
		expect(await locked()).toContain(long.number);
	});

	it('keeps the name of an account that changed there', async () => {
		pretendPull(numberOf('nova'));
		await follow();
		const id = numberOf('nova');
		pretendAccounts.set(id, 'nova-renamed');
		await follow();
		const [kept] = await db
			.select()
			.from(githubAccount)
			.where(eq(githubAccount.personId, people.nova.id));
		expect(kept?.login).toBe('nova-renamed');
		pretendAccounts.set(id, 'nova-test');
	});
});

describe('a review', () => {
	it('is asked for once, and can be taken back', async () => {
		const { number } = pretendPull(numberOf('nova'));
		await follow();
		expect(await askReview(db, people.manager.id, number, '')).toMatchObject({ why: 'changed' });
		expect(await ask(number, 'x'.repeat(501))).toMatchObject({ why: 'long' });
		expect(await ask(number, 'The second file is the one.')).toMatchObject({ did: 'asked' });
		expect(await ask(number)).toMatchObject({ why: 'changed' });
		expect(await countReviews(db)).toBe(1);
		const { waiting } = await readReviews(db, people.manager.id);
		expect(waiting).toMatchObject([
			{
				number,
				author: 'nova.test',
				asked: { message: 'The second file is the one.' },
				mine: false,
				step: 'waiting'
			}
		]);
		expect(await cancelReview(db, people.manager.id, number)).toMatchObject({ why: 'changed' });
		expect(await cancelReview(db, people.nova.id, number)).toMatchObject({ did: 'cancelled' });
		expect(await cancelReview(db, people.nova.id, number)).toMatchObject({ why: 'changed' });
		expect(await countReviews(db)).toBe(0);
	});

	it('goes on GitHub in the name of who wrote it', async () => {
		const one = pretendPull(numberOf('nova'));
		const { number } = one;
		await follow();
		await ask(number);
		expect(await answer('manager', number, { isRead: false })).toMatchObject({ why: 'unread' });
		expect(await answer('manager', number, { what: 'changes' })).toMatchObject({ why: 'empty' });
		expect(await answer('manager', number, { head: 'before' })).toMatchObject({ why: 'changed' });
		expect(one.reviews).toHaveLength(0);
		const text = 'Please say *why* in the comment.';
		expect(await answer('manager', number, { what: 'changes', text })).toMatchObject({
			did: 'changes',
			title: one.title
		});
		expect(one.reviews).toMatchObject([
			{ state: 'CHANGES_REQUESTED', body: text, commit: { oid: one.head }, by: numberOf('manager') }
		]);
		// The same on both sides, before and after the hub looks again.
		for (const look of [false, true]) {
			if (look) await follow();
			expect(await theirs('nova')).toMatchObject([
				{ step: 'unchanged', review: { what: 'changes', by: 'manager.test', text } }
			]);
		}
		expect(await countReviews(db)).toBe(0);
		expect((await readReviews(db, people.manager.id)).answered).toMatchObject([{ number }]);
		const address = `https://github.com/Aurora-Viewer/Made-Up/pull/${String(number)}`;
		expect(await collectPulls(db, people.manager.id)).toMatchObject({
			pullRequests: [],
			reviews: [{ address, answer: 'changes', text }]
		});
		expect(await collectPulls(db, people.nova.id)).toMatchObject({
			pullRequests: [{ address, title: one.title }],
			reviews: []
		});

		// New commits, and it can be asked again.
		one.head = 'next';
		await follow();
		expect(await step(number)).toBe('again');
		await ask(number);
		expect(await step(number)).toBe('waiting');
		expect(await answer('founder', number)).toMatchObject({ did: 'approved' });
		await follow();
		expect(await theirs('nova')).toMatchObject([
			{ step: 'approved', review: { by: 'founder.test', text: null } }
		]);

		// A new commit takes an approval back there: it waits again here.
		one.head = 'last';
		one.reviews.at(-1)!.state = 'DISMISSED';
		one.reviews.splice(0, 1);
		await follow();
		expect(await step(number)).toBe('waiting');
	});

	it('can come from GitHub itself, from someone the hub does not know', async () => {
		const one = pretendPull(numberOf('nova'));
		await follow();
		await ask(one.number);
		one.reviews.push({
			state: 'APPROVED',
			body: '',
			submittedAt: later(1).toISOString(),
			commit: { oid: one.head },
			by: 4
		});
		await follow();
		expect(await theirs('nova')).toMatchObject([{ step: 'approved', review: { by: 'someone' } }]);
		expect(await countReviews(db)).toBe(0);
	});

	it('is not for everyone', async () => {
		const locked = pretendPull(numberOf('nova'), { files: ['LICENSE'] });
		const own = pretendPull(numberOf('manager'));
		await follow();
		await ask(locked.number);
		await askReview(db, people.manager.id, own.number, '');
		expect(await answer('milo', locked.number)).toMatchObject({ why: 'changed' });
		expect(await answer('manager', own.number)).toMatchObject({ why: 'changed' });
		expect(await answer('manager', locked.number)).toMatchObject({ why: 'founders' });
		const said = { what: 'changes', text: 'No.' } as const;
		expect(await answer('manager', locked.number, said)).toMatchObject({ why: 'founders' });
		expect(locked.reviews).toHaveLength(0);
		const comment = { what: 'comment', text: 'A founder looks.' } as const;
		expect(await answer('manager', locked.number, comment)).toMatchObject({ did: 'comment' });
		await follow();
		expect(await step(locked.number)).toBe('answered');
		await ask(locked.number);
		expect(await answer('founder', locked.number)).toMatchObject({ did: 'approved' });
	});

	it('says when GitHub does not take it', async () => {
		const { number } = pretendPull(numberOf('nova'));
		await follow();
		await ask(number);
		const fits = /reviews$/;
		instead = { fits, status: 422 };
		expect(await answer('manager', number)).toMatchObject({ why: 'refused' });
		instead = { fits, status: 502 };
		expect(await answer('manager', number)).toMatchObject({ why: 'failed' });
		expect(await hasPass(db, people.manager.id)).toBe(true);
		// They took it back there.
		instead = { fits, status: 401 };
		expect(await answer('manager', number)).toMatchObject({ why: 'unlinked' });
		expect(await hasPass(db, people.manager.id)).toBe(false);
		expect(await answer('manager', number)).toMatchObject({ why: 'unlinked' });
		expect(await countReviews(db)).toBe(1);
	});
});

describe('what GitHub lets the hub do in their name', () => {
	const given = () => asked.filter(({ path }) => path.endsWith('/grant')).length;

	it('is kept, locked, for who answers, and given back for the others', async () => {
		expect(await hasPass(db, people.manager.id)).toBe(true);
		expect(await hasPass(db, people.nova.id)).toBe(false);
		const kept = await db.select({ keys: githubAccount.keys }).from(githubAccount);
		expect(JSON.stringify(kept)).not.toContain('made-up');
		await link('nova');
		expect(given()).toBe(1);
		await link('manager');
		expect(given()).toBe(1);
	});

	it('is given back once they answer no more', async () => {
		await dropPasses(db, means, connection);
		expect(given()).toBe(0);
		await db.update(person).set({ role: 'developer' }).where(eq(person.id, people.manager.id));
		await dropPasses(db, means, connection);
		await db.update(person).set({ role: 'manager' }).where(eq(person.id, people.manager.id));
		expect(given()).toBe(1);
		expect(await hasPass(db, people.manager.id)).toBe(false);
		expect(await hasPass(db, people.founder.id)).toBe(true);
		await unlinkAccount(db, means, people.founder.id);
		expect(given()).toBe(2);
	});

	it('is renewed when it ends, once', async () => {
		const { number } = pretendPull(numberOf('nova'));
		const other = pretendPull(numberOf('nova'));
		await follow();
		await ask(number);
		await ask(other.number);
		asked = [];
		const renewed = () => asked.filter(({ path }) => path.endsWith('/access_token')).length;
		vi.useFakeTimers({ now: Date.now() + 9 * 60 * 60 * 1000, toFake: ['Date'] });
		try {
			const both = [answer('manager', number), answer('manager', other.number)];
			expect(await Promise.all(both)).toMatchObject([{ did: 'approved' }, { did: 'approved' }]);
			expect(renewed()).toBe(1);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('what its author hears', () => {
	it('is the last thing that happened, until they look', async () => {
		const one = pretendPull(numberOf('nova'));
		const { number } = one;
		await follow();
		const news = () => readPullNews(db, people.nova.id);
		expect(await news()).toEqual([]);
		await ask(number);
		await answer('manager', number, { what: 'comment', text: 'Nice.' });
		expect(await news()).toMatchObject([
			{ kind: 'pull', id: number, what: 'comment', by: 'manager.test', unread: true }
		]);
		expect(await readWholeBell(db, people.nova)).toMatchObject([{ kind: 'pull', unread: true }]);
		expect(await readWholeBell(db, people.manager)).toEqual([]);
		await markPullsRead(db, people.nova.id, later(1));
		expect(await news()).toMatchObject([{ unread: false }]);
		// A page left open since yesterday takes nothing back.
		await markPullsRead(db, people.nova.id, later(-60));
		expect(await news()).toMatchObject([{ unread: false }]);

		Object.assign(one, { state: 'MERGED', endedAt: later(5).toISOString() });
		await follow();
		expect(await news()).toMatchObject([{ what: 'merged', unread: true }]);
		const between = (from: number, to: number) =>
			readPullNews(db, people.nova.id, { after: later(from), until: later(to) });
		expect(await between(2, 10)).toHaveLength(1);
		expect(await between(6, 10)).toHaveLength(0);
	});

	it('is nothing about one that was closed', async () => {
		const one = pretendPull(numberOf('nova'));
		await follow();
		Object.assign(one, { state: 'CLOSED', endedAt: new Date().toISOString() });
		await follow();
		expect(await step(one.number)).toBe('closed');
		expect(await readPullNews(db, people.nova.id)).toEqual([]);
		expect(await db.$count(reviewRequest)).toBe(0);
	});
});
