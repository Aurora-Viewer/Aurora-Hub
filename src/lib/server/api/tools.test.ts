import { and, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rightsOf, type Role } from '../../roles.ts';
import type { ArchivedEntry } from '../../archive.ts';
import { readActivity } from '../activity.ts';
import { bringEntries, readTakenOut } from '../archive.ts';
import { addComment } from '../comments.ts';
import { receiveCrash } from '../crashes/arrive.ts';
import { EXAMPLE, mustRead } from '../crashes/fixtures.ts';
import type { Database } from '../db/index.ts';
import {
	comment,
	crash,
	issue,
	label,
	person,
	post,
	postLabel,
	postStep,
	setting,
	task,
	taskComment,
	taskStep
} from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { giveTo } from '../giving.ts';
import { addTask, addTaskComment } from '../tasks.ts';
import { addTest } from '../tests.ts';
import { wordsOf } from '../words.ts';
import { asJson, list, type Json } from './fixtures.ts';
import { Refused } from './refused.ts';
import type { Desk } from './tool.ts';
import type { Agent } from './tokens.ts';
import { mayUse, MOST_CHANGES, MOST_READS, TOOLS, use } from './use.ts';

vi.mock('../github/connection.ts', async (real) => ({
	...(await real<typeof import('../github/connection.ts')>()),
	readMeans: () => Promise.resolve(undefined)
}));

const SITE = 'https://hub.example';
let db: Database;
let ids: Record<Role, string>;
let problem: number;
let idea: number;
let waiting: number;
let job: number;
let NOW = new Date();

beforeAll(async () => {
	db = await openForTests();
	const roles: Role[] = ['resident', 'moderator', 'developer', 'manager', 'founder'];
	const made = await db
		.insert(person)
		.values(roles.map((role) => ({ username: `${role}.one`, role })))
		.returning({ id: person.id, role: person.role });
	ids = Object.fromEntries(made.map(({ id, role }) => [role, id])) as typeof ids;
	const posts = await db
		.insert(post)
		.values([
			{
				kind: 'problem',
				title: 'Paper lanterns flicker',
				titleWords: [...wordsOf('Paper lanterns flicker').keys()],
				body: 'They **blink** at night.'
			},
			{ kind: 'idea', title: 'More lanterns', body: 'Red ones.', status: 'planned' },
			{ kind: 'problem', title: 'Lanterns nobody saw yet', body: 'Hm.', hidden: 'held' }
		])
		.returning({ id: post.id });
	[problem, idea, waiting] = posts.map(({ id }) => id) as [number, number, number];
	const resident = { id: ids.resident };
	await addComment(db, 'problems', problem, resident.id, 'Mine *too*.');
	job = await addTask(db, { id: ids.manager }, 'Repair the lanterns', {
		body: 'Look at the **shader**.',
		postId: problem
	});
	const developer = { id: ids.developer, role: 'developer', rights: rightsOf('founder') } as const;
	await giveTo(db, developer, { task: job }, { from: undefined, to: ids.developer });
	await addTaskComment(db, { id: ids.manager }, job, 'Not before Friday.');
}, 60_000);

// Every test has its own minute, and its own hour.
beforeEach(() => {
	NOW = new Date(NOW.getTime() + 2 * 60 * 60_000);
});

const TO_READ = ['tasks', 'crashes', 'test-bench'];
const TO_WRITE = ['change-posts', 'link-github', 'write-api'];
/** What readAgent gives: src/lib/server/api/tokens.ts. */
function deskOf(role: Role, writes = true): Desk {
	const all = writes ? [...TO_READ, ...TO_WRITE] : TO_READ;
	const agent: Agent = {
		person: {
			id: ids[role],
			username: `${role}.one`,
			role,
			rights: rightsOf(role).filter((right) => all.includes(right)),
			via: 'Lantern bot',
			photo: null,
			showAdult: false,
			chatNews: false,
			blocked: null
		},
		tokenId: 'one',
		writes: writes && rightsOf(role).includes('write-api'),
		endsAt: NOW
	};
	return { db, agent, site: SITE, now: NOW };
}
async function ask(role: Role, name: string, given: object = {}, writes = true) {
	const one = TOOLS.find((each) => each.name === name);
	if (!one) throw new Error(`No tool ${name}`);
	return asJson(await use(deskOf(role, writes), one, given));
}
async function why(role: Role, name: string, given: object = {}, writes = true) {
	try {
		await ask(role, name, given, writes);
	} catch (reason) {
		if (reason instanceof Refused) return `${String(reason.status)} ${reason.message}`;
		throw reason;
	}
	return 'fine';
}

describe('the list of tools', () => {
	it('has no decision in it', () => {
		const names = TOOLS.filter((one) => one.writes).map((one) => one.name);
		expect(names.toSorted()).toEqual([
			'comment_on_post',
			'comment_on_task',
			'create_task',
			'edit_task',
			'finish_archived',
			'label_post',
			'label_task',
			'link_crash',
			'link_post_to_issue',
			'move_post',
			'move_task',
			'post_update'
		]);
		expect(new Set(TOOLS.map((one) => one.name)).size).toBe(TOOLS.length);
		expect(new Set(TOOLS.map((one) => `${one.method} ${one.path}`)).size).toBe(TOOLS.length);
	});

	it('is shorter for who may do less', () => {
		const names = (role: Role, writes: boolean) =>
			TOOLS.filter((one) => mayUse(deskOf(role, writes).agent, one)).map((one) => one.name);
		expect(names('resident', true)).not.toContain('comment_on_post');
		expect(names('resident', true)).not.toContain('list_tests');
		expect(names('resident', true)).toContain('list_tasks');
		expect(names('developer', false)).toContain('list_tests');
		expect(names('developer', false)).not.toContain('create_task');
		expect(names('developer', true)).toHaveLength(TOOLS.length);
	});
});

/** An entry of the archive. */
const anEntry = (
	number: number,
	title: string,
	more: Partial<ArchivedEntry> = {}
): ArchivedEntry => ({
	number,
	title,
	body: '',
	column: 'check',
	priority: null,
	labels: [],
	epic: null,
	links: [],
	comments: [],
	at: '2026-10-05T12:00:00.000Z',
	...more
});
const archive = (...entries: ArchivedEntry[]) =>
	bringEntries(db, { id: ids.manager }, entries, NOW);

describe('the archive', () => {
	it('is found and read, with all that it had', async () => {
		await archive(
			anEntry(91_001, 'Oil the hinges', {
				body: 'With **care**.',
				priority: 'high',
				labels: ['doors'],
				epic: '1.0 Doors',
				links: [91_002, 91_003],
				comments: [{ at: '2026-10-06T09:00:00.000Z', body: 'Half done.' }]
			}),
			anEntry(91_002, 'Buy hinges')
		);
		const row = {
			number: 91_001,
			name: 'AV-91001',
			title: 'Oil the hinges',
			column: 'check',
			priority: 'high',
			labels: ['doors'],
			epic: '1.0 Doors',
			address: `${SITE}/tasks/archive/91001`
		};
		const found = await ask('developer', 'list_archive', { text: 'hinges' });
		expect(found).toMatchObject({ found: 2, entries: [row, { number: 91_002 }] });
		expect(found).not.toHaveProperty('next');
		expect(list(found.entries)[0]).not.toHaveProperty('text');
		for (const by of [{ label: 'doors' }, { epic: '1.0 Doors' }, { text: 'av-91001' }]) {
			expect((await ask('developer', 'list_archive', by)).entries).toMatchObject([row]);
		}
		expect(
			await ask('developer', 'list_archive', { text: 'hinges', column: 'todo' })
		).toMatchObject({
			found: 0,
			entries: []
		});
		expect(await ask('developer', 'read_archived', { entry: 91_001 })).toMatchObject({
			...row,
			text: 'With **care**.',
			writtenAt: '2026-10-05T12:00:00.000Z',
			comments: [{ at: '2026-10-06T09:00:00.000Z', text: 'Half done.' }],
			links: [
				{ number: 91_002, title: 'Buy hinges' },
				{ number: 91_003, done: true }
			]
		});
	});

	it('has the most urgent first, with its texts too', async () => {
		await archive(
			anEntry(91_030, 'Cobalt a', { body: 'One.' }),
			anEntry(91_031, 'Cobalt b', { body: 'Two.', priority: 'urgent' }),
			anEntry(91_032, 'Cobalt c', { body: 'Three.' })
		);
		for (const texts of [false, true]) {
			const found = await ask('developer', 'list_archive', { text: 'cobalt', texts });
			expect(list(found.entries).map((one) => one.number)).toEqual([91_031, 91_032, 91_030]);
			expect(list(found.entries)[0]?.text).toBe(texts ? 'Two.' : undefined);
		}
	});

	it('takes one thing at a time in its menu', async () => {
		expect(await why('developer', 'list_archive', { label: 'doors', epic: '1.0 Doors' })).toContain(
			'400 Give one of "column", "label" and "epic"'
		);
	});

	it('loses what an agent finished, and its owner can put it back', async () => {
		await archive(anEntry(91_010, 'Sand the floor'));
		expect(await ask('developer', 'finish_archived', { entry: 91_010 })).toMatchObject({
			done: 'taken out',
			name: 'AV-91010',
			undo: 'The person you work for can put it back for an hour, in the Archive.'
		});
		const again = '409 AV-91010 is done: it left the archive.';
		expect(await why('developer', 'finish_archived', { entry: 91_010 })).toBe(again);
		expect(await why('developer', 'read_archived', { entry: 91_010 })).toBe(again);
		for (const name of ['finish_archived', 'read_archived']) {
			expect(await why('developer', name, { entry: 99_999 })).toBe(
				'404 There is no AV-99999 in the archive.'
			);
		}
		expect(await readTakenOut(db, ids.developer, NOW)).toMatchObject([
			{ number: 91_010, via: 'Lantern bot' }
		]);
	});

	it('is for who manages tasks, and only a token that writes takes out', async () => {
		await archive(anEntry(91_020, 'Wax the floor'));
		for (const role of ['resident', 'moderator'] as const)
			for (const [name, given] of [
				['list_archive', {}],
				['read_archived', { entry: 91_020 }],
				['finish_archived', { entry: 91_020 }]
			] as const)
				expect(await why(role, name, given), name).toContain('403');
		expect(await why('developer', 'finish_archived', { entry: 91_020 }, false)).toContain(
			'403 This token only reads'
		);
		expect(await ask('developer', 'read_archived', { entry: 91_020 }, false)).toMatchObject({
			title: 'Wax the floor'
		});
	});

	it('can be gone through by a script, within the reads of a minute', async () => {
		const many = Array.from({ length: 4300 }, (_, turn) =>
			anEntry(200_000 + turn, 'Opal', { body: 'x'.repeat(2000), links: [200_001] })
		);
		for (let at = 0; at < many.length; at += 100) await archive(...many.slice(at, at + 100));
		const seen: number[] = [];
		let asked = 0;
		for (let after: number | undefined = 0; after !== undefined; asked++) {
			const got: Json = await ask('developer', 'list_archive', {
				text: 'opal',
				after,
				rows: 500,
				texts: true
			});
			expect(list(got.entries)[0]).toMatchObject({ text: many[0]?.body, links: [200_001] });
			for (const one of list(got.entries)) seen.push(Number(one.number));
			after = got.next === undefined ? undefined : Number(got.next);
		}
		expect(asked).toBe(9);
		expect(seen).toEqual(many.map((one) => one.number));
	}, 60_000);
});

describe('what everyone reads', () => {
	it('is the problems and the ideas, never what waits for a moderator', async () => {
		const all = await ask('resident', 'search_posts', { text: 'lanterns' });
		expect(all.total).toBe(2);
		expect(list(all.posts)[0]).toMatchObject({
			title: 'More lanterns',
			kind: 'idea',
			status: 'planned'
		});
		const one = await ask('founder', 'search_posts', { kind: 'problem', text: 'lanterns' });
		expect(list(one.posts).map((each) => each.number)).toEqual([problem]);
		expect(await why('founder', 'read_post', { post: waiting })).toContain(
			'404 There is no problem'
		);
		const planned = await ask('resident', 'search_posts', { text: 'lanterns', status: 'planned' });
		expect(planned.posts).toMatchObject([{ number: idea }]);
	});

	it('is a post with its words as they were typed', async () => {
		const found = await ask('resident', 'read_post', { post: problem });
		expect(found).toMatchObject({
			number: problem,
			text: 'They **blink** at night.',
			address: `${SITE}/problems/${String(problem)}`,
			comments: [{ by: 'resident.one', text: 'Mine *too*.', team: false }]
		});
		for (const inTeam of ['labels', 'tasks', 'tests', 'crashes', 'epic']) {
			expect(found).not.toHaveProperty(inTeam);
		}
		const more = await ask('developer', 'read_post', { post: problem });
		expect(more.tasks).toMatchObject([{ number: job, holder: 'developer.one' }]);
	});

	it('says where a post from before the hub came from, and counts the votes it had there', async () => {
		const [made] = await db
			.insert(post)
			.values({ kind: 'idea', title: 'Kites', body: 'x', source: 'fider', oldVotes: 7 })
			.returning({ id: post.id });
		const from = { postId: made!.id, source: 'fider' as const };
		await db.insert(comment).values([
			{ ...from, body: 'Me too' },
			{ ...from, body: 'We like it', byTeam: true }
		]);
		expect(await ask('resident', 'read_post', { post: made!.id })).toMatchObject({
			by: null,
			from: 'fider',
			votes: 7,
			comments: [
				{ by: null, from: 'fider', team: false },
				{ by: null, from: 'team', team: true }
			]
		});
		const all = await ask('resident', 'search_posts', { text: 'kites' });
		expect(all.posts).toMatchObject([{ votes: 7 }]);
	});

	it('is a task, without who has it or what the team says', async () => {
		const found = await ask('resident', 'read_task', { task: job });
		expect(found).toMatchObject({ title: 'Repair the lanterns', text: 'Look at the **shader**.' });
		const said = JSON.stringify(found);
		for (const secret of ['developer.one', 'manager.one', 'Friday', 'version']) {
			expect(said).not.toContain(secret);
		}
		const all = JSON.stringify(await ask('resident', 'list_tasks', { text: 'lanterns' }));
		expect(all).toContain('Repair the lanterns');
		expect(all).not.toContain('developer.one');
		const team = await ask('developer', 'read_task', { task: job });
		expect(team).toMatchObject({
			holder: 'developer.one',
			comments: [{ text: 'Not before Friday.' }]
		});
		expect(await why('resident', 'read_task', { task: 9999 })).toContain('404');
	});

	it('is the groups of crashes, and their reports only for who works on them', async () => {
		const { crashId } = await receiveCrash(db, mustRead(EXAMPLE), NOW);
		const { crashes } = await ask('resident', 'list_crashes');
		expect(crashes).toContainEqual(
			expect.objectContaining({ number: crashId, reports: 1, state: 'open' })
		);
		const one = await ask('resident', 'read_crash', { crash: crashId });
		expect(one).toHaveProperty('signature');
		expect(one).not.toHaveProperty('newest');
		expect((await ask('developer', 'read_crash', { crash: crashId })).newest).toHaveLength(1);
		expect(await why('resident', 'read_crash', { crash: 9999 })).toContain('404');
	});

	it('is not the tests: they are for who has the Test bench', async () => {
		const id = await addTest(
			db,
			{ id: ids.manager },
			{
				title: 'Lanterns at night',
				steps: [{ text: 'Wait for the night', expect: 'They glow' }],
				build: null,
				link: null,
				due: null,
				taskId: job,
				postId: null,
				groups: ['qa'],
				people: []
			}
		);
		expect(await why('resident', 'list_tests')).toContain('403');
		expect((await ask('developer', 'list_tests')).tests).toContainEqual(
			expect.objectContaining({ number: id, title: 'Lanterns at night' })
		);
		expect(await ask('developer', 'read_test', { test: id })).toMatchObject({
			steps: [{ do: 'Wait for the night', expect: 'They glow' }],
			task: { number: job }
		});
	});

	it('is who they work for', async () => {
		expect(await ask('resident', 'my_work')).toMatchObject({
			owner: 'resident.one',
			access: 'read only',
			agent: 'Lantern bot'
		});
		const mine = await ask('developer', 'my_work');
		expect(mine.access).toBe('read and write');
		expect(mine.holds).toMatchObject([{ task: job, title: 'Repair the lanterns' }]);
	});

	it('is the rest of the plan', async () => {
		// Those of the sample data.
		const epics = list((await ask('resident', 'list_epics')).epics);
		const first = Number(epics[0]?.number);
		expect(epics[0]).not.toHaveProperty('owner');
		const epic = await ask('resident', 'read_epic', { epic: first });
		expect(list(epic.items).length).toBeGreaterThan(0);
		expect(JSON.stringify(epic)).not.toContain('"holder"');
		expect(await ask('developer', 'read_epic', { epic: first })).toHaveProperty('owner');
		expect(await why('resident', 'read_epic', { epic: 9999 })).toContain('404');
		expect(list((await ask('resident', 'list_labels')).labels).length).toBeGreaterThan(5);
		const close = await ask('resident', 'find_similar_posts', { title: 'Paper lanterns flicker' });
		expect(list(close.posts)[0]).toMatchObject({ number: problem, close: 'very similar' });
	});
});

describe('what the team changes', () => {
	it('shows under their name, with the name of the token', async () => {
		const text = 'Which graphics card is it?';
		await ask('developer', 'comment_on_post', { post: problem, text, question: true });
		const [asked] = await db.select().from(comment).where(eq(comment.body, text));
		expect(asked).toMatchObject({ authorId: ids.developer, via: 'Lantern bot', question: true });
		const read = await ask('resident', 'read_post', { post: problem });
		expect(list(read.comments)[0]).toMatchObject({
			text,
			question: true,
			agent: 'Lantern bot',
			team: true
		});

		await ask('developer', 'post_update', { post: problem, text: 'We found why.' });
		await ask('developer', 'move_task', { task: job, from: 'doing', to: 'check' }).catch(async () =>
			ask('developer', 'move_task', { task: job, from: 'backlog', to: 'check' })
		);
		await ask('developer', 'comment_on_task', { task: job, text: 'The fix is in.' });
		const { task: made } = await ask('developer', 'create_task', {
			title: 'Dust the lanterns',
			text: 'Softly.',
			post: idea
		});
		const via = 'Lantern bot';
		expect(await db.$count(postStep, eq(postStep.via, via))).toBe(1);
		expect(await db.$count(taskStep, eq(taskStep.via, via))).toBe(2);
		expect(await db.$count(taskComment, eq(taskComment.via, via))).toBe(1);
		const [task2] = await db
			.select()
			.from(task)
			.where(eq(task.id, Number(made)));
		expect(task2).toMatchObject({ via, body: 'Softly.', postId: idea, column: 'backlog' });
		const { rows } = await readActivity(db, 20);
		expect(rows.filter((row) => row.via === via).map((row) => row.deed.is)).toContain('task-made');
	});

	it('is nothing for a token that reads, nor for a resident', async () => {
		const given = { post: problem, text: 'Hi' };
		expect(await why('developer', 'comment_on_post', given, false)).toContain(
			'403 This token only'
		);
		expect(await why('resident', 'comment_on_post', given)).toContain('403');
		expect(await why('resident', 'create_task', { title: 'Mine' })).toContain('403');
		expect(await why('moderator', 'move_post', { post: idea })).toContain('403');
	});

	it('is never a decision, even for a founder', async () => {
		const move = (from: string, to: string, more = {}) =>
			why('founder', 'move_post', { post: problem, from, to, ...more });
		expect(await move('new', 'planned')).toContain('403');
		expect(await move('new', 'released', { version: '0.9.17' })).toContain('403');
		expect(await move('new', 'declined')).toContain('400 "to" is not one of');
		expect(await move('new', 'review')).toBe('fine');
		expect(await move('new', 'review')).toContain('409 Someone changed it');
		expect(
			await why('founder', 'move_post', { post: idea, from: 'planned', to: 'review' })
		).toContain('403');
		const free = { post: idea, from: 'planned', to: 'released' };
		expect(await why('founder', 'move_post', free)).toContain('400 "version"');
		expect(await why('founder', 'move_post', { ...free, to: 'working' })).toBe('fine');
	});

	it('is the labels, by their names', async () => {
		const [one] = await db.select().from(label).where(eq(label.isKind, false)).limit(1);
		const name = one?.name ?? '';
		const has = () =>
			db.$count(postLabel, and(eq(postLabel.postId, problem), eq(postLabel.labelId, one?.id ?? 0)));
		await ask('developer', 'label_post', { post: problem, add: [name] });
		expect(await has()).toBe(1);
		await ask('developer', 'label_post', { post: problem, remove: [name] });
		expect(await has()).toBe(0);
		expect(await why('developer', 'label_post', { post: problem, add: ['nothing'] })).toContain(
			'400 There is no label "nothing"'
		);
		expect(await why('developer', 'label_post', { post: problem })).toContain('400 Nothing to add');
		await ask('developer', 'label_task', { task: job, add: [name] });
		expect((await ask('developer', 'read_task', { task: job })).labels).toEqual([name]);
	});

	it('stops at a freeze, even for the agent of a founder', async () => {
		const until = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
		await db.insert(setting).values({ name: 'freeze', value: until });
		NOW = new Date();
		const [fix] = await db.select().from(label).where(eq(label.inFreeze, true)).limit(1);
		const given = { post: problem, add: [fix?.name ?? ''] };
		expect(await why('founder', 'label_post', given)).toContain('409 There is a bugfix freeze');
		const made = await ask('founder', 'create_task', { title: 'Frozen', labels: given.add });
		expect(made.note).toContain('freeze');
		await db.delete(setting).where(eq(setting.name, 'freeze'));
	});

	it('is the text of a task, when nobody changed it meanwhile', async () => {
		const id = await addTask(db, { id: ids.manager }, 'Fold the paper');
		const { version } = await ask('developer', 'read_task', { task: id });
		await ask('developer', 'edit_task', { task: id, version, text: 'In four.', post: idea });
		const read = await ask('developer', 'read_task', { task: id });
		expect(read).toMatchObject({
			title: 'Fold the paper',
			text: 'In four.',
			post: { number: idea }
		});
		expect(await why('developer', 'edit_task', { task: id, version, title: 'Mine' })).toContain(
			'409'
		);
		await ask('developer', 'edit_task', { task: id, version: read.version, post: 0 });
		expect((await ask('developer', 'read_task', { task: id })).post).toBeUndefined();
		const nothing = { task: id, version: read.version };
		expect(await why('developer', 'edit_task', nothing)).toContain('400 Nothing to change');
	});

	it('is the problem a crash is about', async () => {
		const [group] = await db.select({ id: crash.id }).from(crash).limit(1);
		const about = { crash: group?.id ?? 0, problem };
		await ask('developer', 'link_crash', about);
		expect((await ask('resident', 'read_crash', { crash: about.crash })).problem).toMatchObject({
			number: problem
		});
		expect(await why('developer', 'link_crash', { ...about, problem: idea })).toContain('an idea');
		await ask('developer', 'link_crash', { ...about, problem: 0 });
		expect((await ask('resident', 'read_crash', { crash: about.crash })).problem).toBeUndefined();
	});

	it('cannot tie a post to GitHub when the hub is not connected', async () => {
		const given = { post: problem, issue: 12 };
		expect(await why('developer', 'link_post_to_issue', given)).toContain('409 The hub is not');
		expect(await db.$count(issue)).toBe(0);
	});
});

describe('the limits', () => {
	it('are for all the agents of one person together', async () => {
		for (let count = 0; count < MOST_READS; count += 1) await ask('manager', 'list_labels');
		expect(await why('manager', 'list_labels')).toMatch(/^429 At most 60 reads a minute\. Wait/);
		expect(await why('founder', 'list_labels')).toBe('fine');
		const say = { task: job, text: 'Again' };
		for (let count = 0; count < MOST_CHANGES; count += 1) {
			await ask('manager', 'comment_on_task', say);
		}
		expect(await why('manager', 'comment_on_task', say)).toContain('429 At most 10 changes');
	});
});
