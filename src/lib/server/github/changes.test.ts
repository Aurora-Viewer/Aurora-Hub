import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rightsOf } from '../../roles.ts';
import type { Database } from '../db/index.ts';
import { person, setting } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import type { Asked } from '../way-out.ts';
import { readChanges } from './changes.ts';
import { disconnect, findPlace, keepApp, readConnection, type Means } from './connection.ts';
import { pretendGitHub } from './pretend.ts';

let db: Database;
let founder: { id: string; rights: ReturnType<typeof rightsOf> };
let clock = Date.parse('2027-01-11T12:00:00Z');
let answered: object | undefined;
/** GitHub answers once this is over. */
let thinking = Promise.resolve();
const questions: Record<string, string>[] = [];
const means: Means = {
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true,
	out: async (host, one: Asked) => {
		if (!one.path.endsWith('/graphql')) return pretendGitHub(host, one);
		questions.push((JSON.parse(one.body ?? '') as { variables: Record<string, string> }).variables);
		await thinking;
		return answered
			? { status: 200, headers: {}, text: JSON.stringify({ data: answered }) }
			: { status: 502, headers: {}, text: '' };
	}
};

const release = (tagName: string, publishedAt: string, more = {}) => ({
	tagName,
	publishedAt,
	url: `https://github.com/x/releases/${tagName}`,
	isDraft: false,
	isPrerelease: false,
	...more
});
const pull = (number: number, at: string, login: string | null = 'kai-lumen') => ({
	number,
	title: `Change ${String(number)}`,
	url: `https://github.com/x/pull/${String(number)}`,
	createdAt: at,
	mergedAt: at,
	author: login ? { login } : null
});
const says = (latest: object | null, others: object[] = [], merged: object[] = []) => ({
	repository: { latestRelease: latest, releases: { nodes: others } },
	merged: { issueCount: merged.length, nodes: merged },
	review: { issueCount: 213, nodes: [pull(9, '2027-01-10T08:00:00Z')] }
});
const FIRST = release('v0.9.15', '2027-01-07T20:00:00Z');

/** Someone opens the page, so many minutes after the last time. */
async function look(after = 0) {
	const now = new Date((clock += after * 60_000));
	const { github, later } = await readChanges(db, means, now);
	return { github, later };
}

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	db = await openForTests();
	const [made] = await db
		.insert(person)
		.values({ username: 'founder.test', role: 'founder' })
		.returning({ id: person.id });
	founder = { id: made?.id ?? '', rights: rightsOf('founder') };
}, 60_000);

beforeEach(async () => {
	clock += 60 * 60_000;
	await db.delete(setting).where(eq(setting.name, 'github-changes'));
	await keepApp(db, means, 'word');
	const connection = await readConnection(db, means);
	if (connection) await findPlace(db, connection, founder);
	answered = says(FIRST, [], [pull(3, '2027-01-08T10:00:00Z'), pull(5, '2027-01-09T10:00:00Z')]);
	questions.length = 0;
});

describe('what goes in the next release', () => {
	it('is what was merged since the last one, the newest first', async () => {
		const { github, later } = await look();
		expect(later).toBeUndefined();
		if (github.is !== 'known') throw new Error(github.is);
		expect(github.old).toBe(false);
		expect(github.changes.release).toMatchObject({ name: '0.9.15', at: '2027-01-07T20:00:00Z' });
		expect(github.changes.beta).toBeNull();
		expect(github.changes.merged.newest.map(({ number }) => number)).toEqual([5, 3]);
		expect(github.changes.review.count).toBe(213);
		// The first time, the last release is not known yet.
		expect(questions.map(({ merged }) => merged)).toEqual([
			'repo:Aurora-Viewer/Made-Up is:pr is:merged sort:updated-desc',
			'repo:Aurora-Viewer/Made-Up is:pr is:merged merged:>2027-01-07T20:00:00Z sort:updated-desc'
		]);
	});

	it('is asked every few minutes at most, and the last answer is there meanwhile', async () => {
		await look();
		questions.length = 0;
		expect((await look(2)).later).toBeUndefined();
		expect(questions).toEqual([]);

		answered = says(FIRST, [], [pull(6, '2027-01-11T10:00:00Z')]);
		// The answer comes after both have read: which one is first does not matter.
		let answer = () => {};
		thinking = new Promise((resolve) => (answer = resolve));
		const [one, two] = await Promise.all([look(2), look()]);
		for (const { github } of [one, two]) {
			expect(github).toMatchObject({ old: false, changes: { merged: { count: 2 } } });
		}
		answer();
		await Promise.all([one.later, two.later]);
		expect(questions).toHaveLength(1);
		expect((await look()).github).toMatchObject({ changes: { merged: { count: 1 } } });
	});

	it('begins again with a new release', async () => {
		await look();
		questions.length = 0;
		answered = says(release('v0.9.16', '2027-01-11T20:00:00Z'));
		await (
			await look(5)
		).later;
		expect(questions).toHaveLength(2);
		expect((await look()).github).toMatchObject({ changes: { release: { name: '0.9.16' } } });
	});

	it('has the beta that is newer than the release, and no draft', async () => {
		const beta = { isPrerelease: true };
		answered = says(FIRST, [
			release('v0.9.17-beta.1', '2027-01-10T20:00:00Z', { isDraft: true, isPrerelease: true }),
			release('v0.9.16-beta.2', '2027-01-09T20:00:00Z', beta),
			release('v0.9.16-beta.1', '2027-01-08T20:00:00Z', beta)
		]);
		expect((await look()).github).toMatchObject({ changes: { beta: { name: '0.9.16-beta.2' } } });
		answered = says(FIRST, [release('v0.9.15-beta.4', '2027-01-06T20:00:00Z', beta)]);
		await (
			await look(5)
		).later;
		expect((await look()).github).toMatchObject({ changes: { beta: null } });
	});

	it('goes without a release, and without the name of an account that is gone', async () => {
		answered = says(null, [], [pull(3, '2027-01-08T10:00:00Z', null)]);
		expect((await look()).github).toMatchObject({
			changes: { release: null, merged: { newest: [{ number: 3, by: null }] } }
		});
		expect(questions).toHaveLength(1);
	});
});

describe('when GitHub does not answer', () => {
	it('stays what it was, and says so', async () => {
		await look();
		answered = undefined;
		questions.length = 0;
		await (
			await look(5)
		).later;
		const { github, later } = await look();
		expect(github).toMatchObject({ is: 'known', old: true, changes: { merged: { count: 2 } } });
		// Not asked again at once.
		expect(later).toBeUndefined();
		expect(questions).toHaveLength(1);

		answered = says(FIRST);
		await (
			await look(2)
		).later;
		expect((await look()).github).toMatchObject({ old: false, changes: { merged: { count: 0 } } });
	});

	it('says nothing the first time', async () => {
		answered = undefined;
		expect((await look()).github).toEqual({ is: 'silent' });
		answered = says(FIRST);
		expect((await look(2)).github.is).toBe('known');
	});
});

it('is nothing without a connection', async () => {
	await look();
	await disconnect(db, founder);
	expect((await look()).github).toEqual({ is: 'none' });
	expect((await readChanges(db, undefined)).github).toEqual({ is: 'none' });
});
