import { randomBytes } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Status } from '../../board.ts';
import { rightsOf, type Role } from '../../roles.ts';
import type { Database } from '../db/index.ts';
import { githubAccount, issue, person, post, work } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { giveTo } from '../giving.ts';
import { deleteAccount } from '../profile.ts';
import { moveTo, startWork } from '../steps.ts';
import type { Asked } from '../way-out.ts';
import { readHolder } from '../work.ts';
import { linkAccount, linkAt, readLogin, forgetAccount } from './account.ts';
import { findPlace, keepApp, readConnection, type Connection, type Means } from './connection.ts';
import { followGitHub } from './follow.ts';
import { readIssue } from './issues.ts';
import { tellGitHub } from './tell.ts';
import { pretendAccounts, pretendGitHub, pretendIssues, pretendStrangers } from './pretend.ts';

// Linking an account, then the name on the issue, which goes both ways.

let db: Database;
let connection: Connection;
interface Someone {
	id: string;
	role: Role;
	rights: ReturnType<typeof rightsOf>;
}
const people = {} as Record<'manager' | 'iris' | 'milo' | 'nova', Someone>;
/** A problem of its own for each test, planned, with its issue. */
let id: number;

const project = 'Aurora-Viewer/Made-Up';
const asked: (Asked & { host: string })[] = [];
const means: Means = {
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true,
	out: (host, one) => {
		asked.push({ host, ...one });
		return pretendGitHub(host, one);
	}
};
const link = (who: Someone, code: string) =>
	linkAccount(db, means, connection.keys, who.id, { code, verifier: 'made up' });
const tell = (again = false) => tellGitHub(db, means, again);
const follow = () => followGitHub(db, means);
const holder = async () => (await readHolder(db, id))?.username;
const give = (to: Someone | undefined, from?: Someone) =>
	giveTo(db, people.manager, id, { from: from?.id, to: to?.id });
const onHub = async () => (await db.select().from(issue).where(eq(issue.postId, id)))[0]!;
const onGitHub = async () => pretendIssues.get((await onHub()).number ?? 0)!;
const names = async () => ((await onGitHub()).assignees ?? []).map(({ login }) => login);
/** GitHub's number for a name there. */
const numberOf = (login: string) => [...pretendAccounts].find(([, name]) => name === login)![0];

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	vi.spyOn(console, 'error').mockImplementation(() => {});
	db = await openForTests();
	const roles = { manager: 'manager', iris: 'developer', milo: 'developer', nova: 'resident' };
	for (const [name, role] of Object.entries(roles) as [keyof typeof people, Role][]) {
		const [one] = await db
			.insert(person)
			.values({ username: `${name}.test`, role })
			.returning({ id: person.id });
		people[name] = { id: one!.id, role, rights: rightsOf(role) };
	}
	await keepApp(db, means, 'word');
	await findPlace(db, (await readConnection(db, means))!, people.manager);
	connection = (await readConnection(db, means))!;
}, 60_000);

beforeEach(async () => {
	pretendStrangers.clear();
	await db.delete(githubAccount);
	await db.delete(post);
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title: 'Zebra crossing', body: 'x' })
		.returning({ id: post.id });
	id = made!.id;
	await startWork(db, 'problems', id, people.manager, { project });
	await tell();
	asked.length = 0;
});

describe('linking an account', () => {
	it('asks GitHub which one it is, and keeps nothing that lets the hub act', async () => {
		expect(await link(people.iris, 'iris.codes')).toBe('linked');
		expect(await readLogin(db, people.iris.id)).toBe('iris-codes');
		expect(asked.map(({ host, method, path }) => `${method} ${host}${path}`)).toEqual([
			'POST github.com/login/oauth/access_token',
			'GET api.github.com/user',
			'DELETE api.github.com/applications/made-up/grant'
		]);
		expect(JSON.parse(asked[0]!.body!)).toMatchObject({
			code: 'iris.codes',
			code_verifier: 'made up',
			redirect_uri: 'https://hub.example/profile/github/back'
		});
		expect(JSON.stringify(await db.select().from(githubAccount))).not.toContain('made-up-');
	});

	it('gives back what that account wrote before the hub, and unlinking takes nothing away', async () => {
		await link(people.nova, 'nova.doors');
		const sourceAccount = numberOf('nova-doors');
		const write = async (title: string) => {
			const made = { kind: 'idea' as const, title, body: 'x', source: 'github' as const };
			const [one] = await db
				.insert(post)
				.values({ ...made, sourceAccount, oldVotes: 3 })
				.returning({ id: post.id });
			return one!.id;
		};
		const authorOf = async (one: number) =>
			(await db.select({ by: post.authorId }).from(post).where(eq(post.id, one)))[0]?.by;
		// The import came after the link: the same account linked again is enough.
		const first = await write('Kites');
		await link(people.nova, 'nova.doors');
		expect(await authorOf(first)).toBe(people.nova.id);

		await forgetAccount(db, people.nova.id);
		expect(await authorOf(first)).toBe(people.nova.id);
		const second = await write('Boats');
		expect(await link(people.iris, 'iris.codes')).toBe('linked');
		expect(await authorOf(second)).toBeNull();
		await link(people.iris, 'nova.doors');
		expect([await authorOf(first), await authorOf(second)]).toEqual([
			people.nova.id,
			people.iris.id
		]);
	});

	it('gives back what GitHub let it do even when the rest fails', async () => {
		const out: Means['out'] = (host, one) =>
			one.path === '/user' ? Promise.reject(new Error('away')) : means.out(host, one);
		const linking = { code: 'iris.codes', verifier: 'made up' };
		await expect(
			linkAccount(db, { ...means, out }, connection.keys, people.iris.id, linking)
		).rejects.toThrow('away');
		expect(asked.at(-1)?.method).toBe('DELETE');
		expect(await readLogin(db, people.iris.id)).toBeUndefined();
	});

	it('does not believe a word that GitHub does not know', async () => {
		await expect(link(people.iris, '')).rejects.toThrow('bad_verification_code');
		expect(await readLogin(db, people.iris.id)).toBeUndefined();
	});

	it('gives one account to one person', async () => {
		await link(people.iris, 'iris.codes');
		expect(await link(people.milo, 'iris.codes')).toBe('taken');
		expect(await readLogin(db, people.milo.id)).toBeUndefined();
		// The same person can link it again, or another one.
		expect(await link(people.iris, 'iris.codes')).toBe('linked');
		expect(await link(people.iris, 'iris.other')).toBe('linked');
		expect(await readLogin(db, people.iris.id)).toBe('iris-other');
		expect(await link(people.milo, 'iris.codes')).toBe('linked');
	});

	it('goes with the account of the hub', async () => {
		const [gone] = await db
			.insert(person)
			.values({ username: 'gone.test' })
			.returning({ id: person.id });
		await link({ ...people.iris, id: gone!.id }, 'gone.codes');
		await deleteAccount(db, gone!.id);
		expect(await db.$count(githubAccount)).toBe(0);
	});

	it('leads to GitHub, with the fingerprint of what only the hub can say', () => {
		const linking = { state: 'a word', verifier: 'a'.repeat(64) };
		const there = new URL(linkAt(means, { clientId: 'Iv1.x' }, linking, 'iris.test'));
		expect(there.origin + there.pathname).toBe('https://github.com/login/oauth/authorize');
		expect(there.searchParams.get('state')).toBe('a word');
		expect(there.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/);
		expect(there.href).not.toContain(linking.verifier);
	});
});

describe('the name on the issue', () => {
	it('is the one of who holds the post', async () => {
		await link(people.iris, 'iris.codes');
		await link(people.milo, 'milo.codes');
		await give(people.iris);
		await tell();
		expect(await names()).toEqual(['iris-codes']);
		await give(people.milo, people.iris);
		await tell();
		expect(await names()).toEqual(['milo-codes']);
		await give(undefined, people.milo);
		await tell();
		expect(await names()).toEqual([]);
		// It knows it all.
		asked.length = 0;
		await tell(true);
		expect(asked).toEqual([]);
	});

	it('is given as soon as they link their account', async () => {
		await give(people.iris);
		await tell();
		expect(await names()).toEqual([]);
		expect(await readIssue(db, id, people.manager)).toMatchObject({ unlinked: 'iris.test' });
		await link(people.iris, 'iris.codes');
		await tell();
		expect(await names()).toEqual(['iris-codes']);
		expect((await readIssue(db, id, people.manager))?.unlinked).toBeUndefined();
	});

	it('leaves alone those someone assigned there', async () => {
		const stranger = { id: 7, login: 'someone-else' };
		(await onGitHub()).assignees = [stranger];
		await follow();
		expect(await holder()).toBeUndefined();
		await link(people.iris, 'iris.codes');
		await give(people.iris);
		await tell();
		expect(await names()).toEqual(['someone-else', 'iris-codes']);
		await give(undefined, people.iris);
		await tell();
		expect(await names()).toEqual(['someone-else']);
	});

	it('follows an account that changed its name there', async () => {
		await link(people.iris, 'iris.codes');
		pretendAccounts.set(numberOf('iris-codes'), 'iris-now');
		await give(people.iris);
		await tell();
		expect(await names()).toEqual(['iris-now']);
		expect(await readLogin(db, people.iris.id)).toBe('iris-now');
	});

	it('says that GitHub said no, and tries again later', async () => {
		await link(people.iris, 'iris.codes');
		pretendStrangers.add(numberOf('iris-codes'));
		await give(people.iris);
		await tell();
		expect(await readIssue(db, id, people.manager)).toMatchObject({ is: 'refused' });
		// The hub does not take the post away from them for that.
		await follow();
		expect(await holder()).toBe('iris.test');
		pretendStrangers.clear();
		await tell(true);
		expect(await names()).toEqual(['iris-codes']);
		expect(await readIssue(db, id, people.manager)).toMatchObject({ is: 'open' });
	});

	it('stays once the work is done, and when the account is not linked any more', async () => {
		await link(people.iris, 'iris.codes');
		await give(people.iris);
		await tell();
		await moveTo(db, 'problems', id, people.manager, { from: 'working', to: 'fixed' });
		await tell();
		expect(await names()).toEqual(['iris-codes']);
		await moveTo(db, 'problems', id, people.manager, { from: 'fixed', to: 'working' });
		await forgetAccount(db, people.iris.id);
		await tell();
		await follow();
		expect(await names()).toEqual(['iris-codes']);
		expect(await holder()).toBe('iris.test');
	});
});

describe('the holder of a post', () => {
	const status = async (): Promise<Status> =>
		(await db.select({ status: post.status }).from(post).where(eq(post.id, id)))[0]!.status;

	it('changes when someone changes it on GitHub', async () => {
		await link(people.iris, 'iris.codes');
		await link(people.milo, 'milo.codes');
		const account = (login: string) => ({ id: numberOf(login), login });
		const there = await onGitHub();
		there.assignees = [account('iris-codes')];
		await follow();
		expect(await holder()).toBe('iris.test');
		expect(await status()).toBe('working');
		const [said] = await db.select().from(work).orderBy(desc(work.id)).limit(1);
		expect(said).toMatchObject({ what: 'assigned', personId: null });
		// The hub has nothing to tell GitHub about it.
		asked.length = 0;
		await tell();
		expect(asked).toEqual([]);

		there.assignees = [account('milo-codes')];
		await follow();
		expect(await holder()).toBe('milo.test');
		there.assignees = [];
		await follow();
		expect(await holder()).toBeUndefined();
		await follow();
		expect(await db.$count(work, eq(work.postId, id))).toBe(3);
	});

	it('is what the team said here, when both changed', async () => {
		await link(people.iris, 'iris.codes');
		await link(people.milo, 'milo.codes');
		(await onGitHub()).assignees = [{ id: numberOf('iris-codes'), login: 'iris-codes' }];
		await give(people.milo);
		await follow();
		expect(await holder()).toBe('milo.test');
		await tell();
		expect(await names()).toEqual(['iris-codes', 'milo-codes']);
	});

	it('is never someone who does not work on posts', async () => {
		await link(people.nova, 'nova.codes');
		(await onGitHub()).assignees = [{ id: numberOf('nova-codes'), login: 'nova-codes' }];
		await follow();
		expect(await holder()).toBeUndefined();
	});
});
