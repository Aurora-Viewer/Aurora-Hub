import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rightsOf, type Holder } from '../roles.ts';
import { readActivity } from './activity.ts';
import type { Database } from './db/index.ts';
import { issue, person, post } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { isFrozen, readFreeze, setFreeze } from './freeze.ts';
import { findPlace, keepApp, readConnection, type Means } from './github/connection.ts';
import { followGitHub } from './github/follow.ts';
import { tellGitHub } from './github/issues.ts';
import { pretendGitHub, pretendIssues } from './github/pretend.ts';
import {
	addLabel,
	allowLabel,
	readLabelNames,
	readLabels,
	readLabelsOf,
	removeLabel,
	setLabel
} from './labels.ts';
import { startWork } from './steps.ts';

let db: Database;
const people = {} as Record<'founder' | 'developer' | 'moderator', Holder & { id: string }>;
/** A problem of its own for each test. */
let id: number;

const project = 'Aurora-Viewer/Made-Up';
const now = new Date('2026-06-15T12:00:00Z');
const until = new Date('2026-06-18T19:00:00Z');
const asked: string[] = [];
const means: Means = {
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true,
	out: (host, one) => {
		asked.push(`${one.method} ${one.path}`);
		return pretendGitHub(host, one);
	}
};

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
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
	await db.delete(post);
	await setFreeze(db, people.founder, undefined, now);
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title: 'Zebra crossing', body: 'x' })
		.returning({ id: post.id });
	id = made!.id;
	asked.length = 0;
});

const find = async (name: string) =>
	(await readLabels(db)).find((label) => label.name === name)?.id ?? 0;
const put = async (name: string, wanted = true, who = people.founder, at = now) =>
	setLabel(db, 'problems', id, who, await find(name), wanted, at);
const names = () => readLabelNames(db, id);
const start = (who = people.founder, more = {}, at = now) =>
	startWork(db, 'problems', id, who, { project, ...more }, at);
const freeze = (day: Date | null = null, at = now) =>
	setFreeze(db, people.founder, { until: day }, at);
/** What the activity log says of one thing, the newest first. */
const log = async (about: 'label' | 'freeze' | 'issue') => {
	const { rows } = await readActivity(db, 50);
	return rows.map(({ deed }) => deed).filter(({ is }) => is === about);
};

describe('the labels of a post', () => {
	it('begin with the kinds of work, then the parts of Aurora from A to Z', async () => {
		const all = await readLabels(db);
		expect(all.slice(0, 5).map(({ name }) => name)).toEqual([
			'fix',
			'performance',
			'feature',
			'docs',
			'audio-voice'
		]);
		expect(all.filter(({ inFreeze }) => inFreeze).map(({ name }) => name)).toEqual([
			'fix',
			'performance'
		]);
	});

	it('come and go, and coming twice changes nothing', async () => {
		expect([await put('fix'), await put('fix'), await put('avatar')]).toEqual([
			'done',
			'done',
			'done'
		]);
		expect(await names()).toEqual(['avatar', 'fix']);
		expect(await readLabelsOf(db, id)).toHaveLength(2);
		await put('avatar', false);
		expect(await names()).toEqual(['fix']);
	});

	it('need a post in its own list, and a label that is there', async () => {
		const fix = await find('fix');
		expect(await setLabel(db, 'ideas', id, people.founder, fix, true, now)).toBe('gone');
		expect(await setLabel(db, 'problems', id, people.founder, 999_999, true, now)).toBe('gone');
		expect(await names()).toEqual([]);
	});
});

describe('the list of labels', () => {
	it('takes a new one, once', async () => {
		expect(await addLabel(db, people.founder, 'Voice chat', now)).toBe('done');
		expect(await addLabel(db, people.founder, 'voice-chat', now)).toBe('known');
		expect(await addLabel(db, people.founder, '…', now)).toBe('name');
		expect((await log('label'))[0]).toEqual({ is: 'label', name: 'voice-chat', did: 'added' });
	});

	it('loses one, and so do its posts and what the hub knows of their issues', async () => {
		await addLabel(db, people.founder, 'gone soon', now);
		await put('gone-soon');
		await start();
		await tellGitHub(db, means);
		expect(await removeLabel(db, people.founder, await find('gone-soon'), now)).toBe(true);
		expect(await names()).toEqual([]);
		const [had] = await db.select().from(issue).where(eq(issue.postId, id));
		expect(had?.labels).toEqual([]);
		// GitHub is not asked to take it off.
		asked.length = 0;
		await tellGitHub(db, means);
		expect(asked).toEqual([]);
		expect(pretendIssues.get(had?.number ?? 0)?.labels).toEqual(['gone-soon']);
	});

	it('keeps the kinds of work', async () => {
		expect(await removeLabel(db, people.founder, await find('docs'), now)).toBe(false);
		expect(await find('docs')).toBeGreaterThan(0);
	});
});

describe('the labels of an issue', () => {
	const there = async () => {
		const [had] = await db.select().from(issue).where(eq(issue.postId, id));
		return pretendIssues.get(had?.number ?? 0)!;
	};
	const look = async () => {
		await tellGitHub(db, means);
		await followGitHub(db, means);
	};

	it('are there from the start', async () => {
		await put('fix');
		await start();
		await look();
		expect((await there()).labels).toEqual(['fix']);
		expect(asked.filter((one) => one.includes('/labels'))).toEqual([]);
	});

	it('change with those of the post', async () => {
		await put('fix');
		await start();
		await look();
		await put('avatar');
		await put('fix', false);
		await look();
		expect((await there()).labels).toEqual(['avatar']);
		asked.length = 0;
		await look();
		expect(asked.filter((one) => one.includes('/labels'))).toEqual([]);
	});

	it('come back when someone changes them on GitHub', async () => {
		await put('fix');
		await start();
		await look();
		// Only the labels that the hub has: the others are of GitHub alone.
		(await there()).labels = ['Avatar', 'needs-triage'];
		await look();
		expect(await names()).toEqual(['avatar']);
		await look();
		expect((await there()).labels).toEqual(['Avatar', 'needs-triage']);
	});

	it('keep what changed on both sides at the same time', async () => {
		await put('fix');
		await put('chat');
		await start();
		await look();
		await put('avatar');
		(await there()).labels = ['fix', 'render'];
		await followGitHub(db, means);
		expect(await names()).toEqual(['avatar', 'fix', 'render']);
		await look();
		expect((await there()).labels?.toSorted()).toEqual(['avatar', 'fix', 'render']);
	});
});

describe('the bugfix freeze', () => {
	it('is off, then on until its day, and ends by itself', async () => {
		expect(await readFreeze(db, now)).toBeUndefined();
		expect(await freeze(until)).toBe('off');
		expect(await readFreeze(db, now)).toEqual({ until, labels: ['fix', 'performance'] });
		expect(await readFreeze(db, until)).toBeUndefined();
		expect((await log('freeze'))[0]).toEqual({
			is: 'freeze',
			on: true,
			until,
			byItself: false
		});
	});

	it('says nothing twice in the activity log', async () => {
		await freeze();
		const before = await log('freeze');
		expect(await freeze()).toBe('on');
		expect(await log('freeze')).toEqual(before);
	});

	it('stops a post without one of its labels', async () => {
		await put('feature');
		await freeze();
		expect(await start(people.developer)).toEqual({ refused: 'frozen' });
		expect(await isFrozen(db, id, now)).toBe(true);
		// And "anyway" is for the founders.
		expect(await start(people.developer, { anyway: true })).toEqual({ refused: 'frozen' });
	});

	it('lets through a post with one of them', async () => {
		await put('performance');
		await freeze();
		expect(await isFrozen(db, id, now)).toBe(false);
		expect(await start(people.developer)).toMatchObject({ started: true });
	});

	it('lets a founder start it anyway, and keeps it in the activity log', async () => {
		await freeze();
		expect(await start()).toEqual({ refused: 'frozen' });
		expect(await start(people.founder, { anyway: true })).toMatchObject({ started: true });
		expect((await log('issue'))[0]).toMatchObject({ anyway: true });
	});

	it('says nothing of "anyway" when there was no freeze', async () => {
		await start(people.founder, { anyway: true });
		expect((await log('issue'))[0]).toMatchObject({ anyway: false });
	});

	it('does not stop a link to an issue that is there', async () => {
		await freeze();
		expect(await start(people.founder, { number: 7 })).toMatchObject({ started: true });
	});

	it('is not ended by a label: only a founder gives one of those', async () => {
		await freeze();
		expect(await put('fix', true, people.moderator)).toBe('frozen');
		expect(await put('avatar', true, people.moderator)).toBe('done');
		expect(await put('fix')).toBe('done');
		expect(await put('fix', false, people.moderator)).toBe('done');
	});

	it('has other labels when a founder says so, and one at least', async () => {
		const [fix, performance, docs] = [
			await find('fix'),
			await find('performance'),
			await find('docs')
		];
		expect(await allowLabel(db, people.founder, docs, true, now)).toBe(true);
		expect(await allowLabel(db, people.founder, performance, false, now)).toBe(true);
		await freeze();
		expect((await readFreeze(db, now))?.labels).toEqual(['fix', 'docs']);
		expect(await allowLabel(db, people.founder, docs, false, now)).toBe(true);
		expect(await allowLabel(db, people.founder, fix, false, now)).toBe(false);
		expect(await allowLabel(db, people.founder, await find('chat'), true, now)).toBe(false);
		await allowLabel(db, people.founder, performance, true, now);
		expect((await log('label'))[0]).toEqual({
			is: 'label',
			name: 'performance',
			did: 'allowed'
		});
	});
});
