import { and, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en.ts';
import { fr } from '../../i18n/fr.ts';
import { ja } from '../../i18n/ja.ts';
import { rightsOf, type Role } from '../../roles.ts';
import { MOST_RELATED } from '../../tasks.ts';
import type { ArchivedEntry } from '../../archive.ts';
import { readActivity } from '../activity.ts';
import { bringEntries, readTakenOut } from '../archive.ts';
import { readWholeBell } from '../bell.ts';
import { isShown } from '../board.ts';
import { addComment } from '../comments.ts';
import { receiveCrash } from '../crashes/arrive.ts';
import { EXAMPLE, mustRead } from '../crashes/fixtures.ts';
import type { Database } from '../db/index.ts';
import {
	comment,
	crash,
	issue,
	label,
	message,
	person,
	post,
	postLabel,
	postStep,
	request,
	roleRight,
	setting,
	task,
	taskComment,
	taskLink,
	taskStep,
	work
} from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { addFeedPost } from '../feed.ts';
import { giveTo, undoWork } from '../giving.ts';
import { anEntry } from '../import/testing-archive.ts';
import { markTaskRead } from '../task-news.ts';
import { addTask, addTaskComment, moveTask, readTask, removeTask } from '../tasks.ts';
import { addTest } from '../tests.ts';
import { readHolder, setTaking } from '../work.ts';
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
			'let_go_task',
			'link_crash',
			'link_post_to_issue',
			'move_post',
			'move_task',
			'post_update',
			'relate_tasks',
			'take_task'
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

const archive = (...entries: ArchivedEntry[]) =>
	bringEntries(db, { id: ids.manager }, entries, NOW);

describe('the archive', () => {
	it('is found and read, with all that it had', async () => {
		await archive(
			anEntry(91_001, 'Oil the hinges', {
				body: 'With **care**.',
				column: 'check',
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
				{ number: 91_003, inArchive: false }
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

	it('says which of its links are done', async () => {
		await archive(anEntry(91_040, 'Fix the door', { links: [91_041] }), anEntry(91_041, 'Find it'));
		await ask('developer', 'finish_archived', { entry: 91_041 });
		expect((await ask('developer', 'read_archived', { entry: 91_040 })).links).toEqual([
			{ number: 91_041, done: true }
		]);
	});

	it('is the exception that people read of before they let an agent in', () => {
		for (const t of [en, fr, ja]) {
			const archive = t.archive.title.toLowerCase();
			expect(t.agents.facts.join(' ').toLowerCase()).toContain(archive);
			expect(t.members.rights['write-api'].hint.toLowerCase()).toContain(archive);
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

/** Everything a list has, part by part, as a script reads it. */
async function goThrough(
	role: Role,
	name: string,
	what: string,
	given: object = {},
	rows = 2
): Promise<Json[]> {
	const all: Json[] = [];
	for (let after: number | undefined = 0; after !== undefined;) {
		const got: Json = await ask(role, name, { ...given, after, rows }, false);
		all.push(...list(got[what]));
		after = got.next === undefined ? undefined : Number(got.next);
	}
	return all;
}

describe('a whole list', () => {
	it('is every post that everyone sees, the not planned ones too, and nothing hidden', async () => {
		const made = await db
			.insert(post)
			.values([
				{ kind: 'idea', title: 'Basalt one', body: 'First.' },
				{ kind: 'idea', title: 'Basalt two', body: 'Second.', status: 'declined' },
				{ kind: 'problem', title: 'Basalt three', body: 'Third.', steps: 'Look up.' },
				{ kind: 'problem', title: 'Basalt four', body: 'Fourth.', hidden: 'held' },
				{ kind: 'idea', title: 'Basalt five', body: 'Fifth.', why: 'It is dark.' }
			])
			.returning({ id: post.id });
		const shown = made.filter((_, turn) => turn !== 3).map(({ id }) => id);
		const all = await goThrough('resident', 'search_posts', 'posts', {
			text: 'basalt',
			texts: true
		});
		expect(all.map((one) => one.number)).toEqual(shown);
		expect(all[2]).toMatchObject({ text: 'Third.', howToSeeIt: 'Look up.', comments: 0 });
		expect(all[3]).toMatchObject({ text: 'Fifth.', whyItHelps: 'It is dark.' });
		expect(all[0]).toHaveProperty('changedAt');
		expect(all[0]).not.toHaveProperty('howToSeeIt');
		const ideas = await goThrough('resident', 'search_posts', 'posts', {
			text: 'basalt',
			kind: 'idea'
		});
		expect(ideas.map((one) => one.title)).toEqual(['Basalt one', 'Basalt two', 'Basalt five']);
		expect(ideas[0]).not.toHaveProperty('text');
		const every = await goThrough('moderator', 'search_posts', 'posts', {}, 500);
		expect(every.length).toBe(await db.$count(post, isShown));
		expect(JSON.stringify(every)).not.toContain('Basalt four');
	});

	it('is every task, those that are over too, and who has it for the team only', async () => {
		const made: number[] = [];
		for (const title of ['Gypsum one', 'Gypsum two', 'Gypsum three']) {
			made.push(await addTask(db, { id: ids.manager }, title, { body: 'Dig.' }));
		}
		const [first = 0, second = 0, third = 0] = made;
		await moveTask(db, { id: ids.manager }, second, { from: 'backlog', to: 'done' });
		const manager = { id: ids.manager, role: 'manager', rights: rightsOf('founder') } as const;
		await giveTo(db, manager, { task: first }, { from: undefined, to: ids.founder });
		const given = { text: 'gypsum', texts: true };
		const team = await goThrough('developer', 'list_tasks', 'tasks', given);
		expect(team.map((one) => [one.number, one.column, one.text])).toEqual([
			[first, 'backlog', 'Dig.'],
			[second, 'done', 'Dig.'],
			[third, 'backlog', 'Dig.']
		]);
		expect(team[0]).toMatchObject({ holder: 'founder.one', comments: 0 });
		const outside = await goThrough('resident', 'list_tasks', 'tasks', given);
		expect(outside).toHaveLength(3);
		expect(JSON.stringify(outside)).not.toContain('founder.one');
		expect(outside[0]).not.toHaveProperty('comments');
		const done = await goThrough('developer', 'list_tasks', 'tasks', { ...given, column: 'done' });
		expect(done.map((one) => one.number)).toEqual([second]);
		const mine = { ...given, mine: true };
		const held = await goThrough('founder', 'list_tasks', 'tasks', mine);
		expect(held.map((one) => one.number)).toEqual([first]);
		const both = { ...mine, column: 'todo' };
		expect(await goThrough('founder', 'list_tasks', 'tasks', both)).toEqual([]);
	});

	it('does not miss what was there when something before it leaves', async () => {
		const made: number[] = [];
		for (const title of ['Slate a', 'Slate b', 'Slate c', 'Slate d']) {
			made.push(await addTask(db, { id: ids.manager }, title));
		}
		const given = { text: 'slate', rows: 2 };
		const first = await ask('developer', 'list_tasks', { ...given, after: 0 }, false);
		expect(first).toMatchObject({ total: 4, next: made[1] });
		await removeTask(db, { id: ids.manager }, made[0] ?? 0);
		const after = Number(first.next);
		const second = await ask('developer', 'list_tasks', { ...given, after }, false);
		expect(list(second.tasks).map((one) => one.number)).toEqual(made.slice(2));
		expect(second).not.toHaveProperty('next');
	});

	it('changes nothing for who does not ask for it', async () => {
		const tasks = await ask('resident', 'list_tasks');
		expect(tasks).toHaveProperty('columns');
		expect(tasks).not.toHaveProperty('tasks');
		const posts = await ask('resident', 'search_posts', { kind: 'idea', rows: 100 });
		expect(JSON.stringify(posts)).toContain('Basalt one');
		expect(JSON.stringify(posts)).not.toContain('Basalt two');
		expect(posts).not.toHaveProperty('next');
		const texts = await ask('resident', 'search_posts', { text: 'basalt three', texts: true });
		expect(texts.posts).toMatchObject([{ text: 'Third.' }]);
		const withTexts = await ask('resident', 'list_tasks', { text: 'gypsum one', texts: true });
		expect(JSON.stringify(withTexts.columns)).toContain('"text":"Dig."');
	});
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

	it('is the news of their tasks, which stay new for them', async () => {
		const one = await addTask(db, { id: ids.developer }, 'Count the lanterns', {}, NOW);
		const text = 'How many, @developer.one?';
		await addTaskComment(db, { id: ids.manager }, one, text, [], NOW);
		for (const time of ['first', 'again']) {
			const { news } = await ask('developer', 'my_work', {}, false);
			expect(list(news)[0], time).toEqual({
				task: one,
				title: 'Count the lanterns',
				at: NOW.toISOString(),
				unread: true,
				what: [{ what: 'named', by: 'manager.one' }],
				address: `${SITE}/tasks/${String(one)}`
			});
		}
		await markTaskRead(db, ids.developer, one, NOW);
		const { news } = await ask('developer', 'my_work', {}, false);
		expect(list(news)[0]).toMatchObject({ task: one, unread: false });
		// Who does not manage tasks gets none, nor the word.
		expect(await ask('resident', 'my_work')).not.toHaveProperty('news');
		expect(await ask('moderator', 'my_work')).not.toHaveProperty('news');
	});

	it('is no news of the wall of the team, nor of a private request', async () => {
		await addFeedPost(db, ids.founder, { body: 'Secret, @manager.one' }, [], NOW);
		const before = new Date(NOW.getTime() - 60_000);
		const [asked] = await db
			.insert(request)
			.values({
				topic: 'other',
				subject: 'Secret too',
				authorId: ids.resident,
				holderId: ids.manager,
				takenAt: before,
				createdAt: before
			})
			.returning({ id: request.id });
		const said = { requestId: asked?.id ?? 0, authorId: ids.resident, fromTeam: false };
		await db.insert(message).values({ ...said, body: 'Hm.', createdAt: NOW });
		// Both are in the bell of that person.
		const manager = { id: ids.manager, username: 'manager.one', role: 'manager' } as const;
		const bell = await readWholeBell(db, { ...manager, rights: rightsOf('manager') });
		expect(bell.map((line) => line.kind)).toEqual(expect.arrayContaining(['feed', 'request']));
		const mine = JSON.stringify(await ask('manager', 'my_work'));
		expect(mine).toContain('"news":[');
		expect(mine).not.toContain('Secret');
	});

	it('is thirty lines of news at most, the newest first', async () => {
		const many = Array.from({ length: 31 }, (_, place) => ({
			title: `Lantern ${String(place)}`,
			authorId: ids.founder
		}));
		const made = await db.insert(task).values(many).returning({ id: task.id });
		const old = new Date(NOW.getTime() - 60_000);
		await db.insert(taskComment).values(
			made.map(({ id }, place) => ({
				taskId: id,
				authorId: ids.manager,
				body: 'Seen.',
				createdAt: new Date(old.getTime() + place)
			}))
		);
		const news = list((await ask('founder', 'my_work')).news);
		expect(news).toHaveLength(30);
		expect(news[0]).toMatchObject({ title: 'Lantern 30' });
		await db.delete(task).where(eq(task.authorId, ids.founder));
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

	it('files what is left of a task, related to it, in one change each', async () => {
		const one = await addTask(db, { id: ids.manager }, 'Merge the lanterns', {}, NOW);
		for (const [title, column] of [
			['Dim them later', undefined],
			['Look at them on the grid', 'check']
		] as const) {
			const given = { title, column, related: [one] };
			const made = await ask('developer', 'create_task', given);
			expect(made).toMatchObject({ done: 'created', column: column ?? 'backlog' });
		}
		const { related } = await ask('resident', 'read_task', { task: one });
		const at = (id: unknown) => `${SITE}/tasks/${String(id)}`;
		const [check, later] = list(related);
		// Nothing else: who holds them is for the team.
		expect(related).toEqual([
			{
				task: check?.task,
				title: 'Look at them on the grid',
				column: 'check',
				address: at(check?.task)
			},
			{ task: later?.task, title: 'Dim them later', column: 'backlog', address: at(later?.task) }
		]);
		expect((await ask('resident', 'read_task', { task: job })).related).toBeUndefined();
	});

	it('relates nothing at all when one number is wrong', async () => {
		const [one, two, three] = [
			await addTask(db, { id: ids.manager }, 'Red lanterns', {}, NOW),
			await addTask(db, { id: ids.manager }, 'Blue lanterns', {}, NOW),
			await addTask(db, { id: ids.manager }, 'Green lanterns', {}, NOW)
		];
		const relate = (given: object) => why('developer', 'relate_tasks', { task: one, ...given });
		expect(await relate({ add: [two, 999_999] })).toBe(
			'404 There is no task with one of these numbers.'
		);
		expect(await relate({ add: [one] })).toBe('400 A task is not related to itself.');
		expect(await relate({})).toBe('400 Nothing to change: give "add" or "remove".');
		expect(await relate({ add: [] })).toContain('400 Nothing to change');
		const before = await db.$count(task);
		const lost = { title: 'Lost', related: [two, 999_999] };
		expect(await why('developer', 'create_task', lost)).toContain('404 There is no task with one');
		expect(await db.$count(task)).toBe(before);

		expect(await relate({ add: [three] })).toBe('fine');
		expect(await relate({ add: [two], remove: [three] })).toBe('fine');
		expect(await why('resident', 'relate_tasks', { task: one, add: [two] })).toContain('403');
		const { tasks } = await ask('resident', 'list_tasks', { after: one - 1, rows: 3 });
		expect(list(tasks).map((each) => [each.number, each.related])).toEqual([
			[one, [two]],
			[two, [one]],
			[three, undefined]
		]);
	});

	it('says when a task has too many related ones', async () => {
		const one = await addTask(db, { id: ids.manager }, 'A hundred lanterns', {}, NOW);
		const made = await db
			.insert(task)
			.values(Array.from({ length: MOST_RELATED }, () => ({ title: 'One of them' })))
			.returning({ id: task.id });
		await db.insert(taskLink).values(made.map(({ id }) => ({ oneId: one, otherId: id })));
		const many = '409 A task has 100 related tasks at most.';
		expect(await why('developer', 'relate_tasks', { task: one, add: [job] })).toBe(many);
		expect(await why('developer', 'create_task', { title: 'More', related: [one] })).toBe(many);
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

describe('a task that an agent takes', () => {
	const free = (title: string) => addTask(db, { id: ids.manager }, title, {}, NOW);
	const mayTakeWork = (wanted: boolean) => setTaking(db, { id: ids.manager }, wanted, NOW);
	const holderOf = async (id: number) => (await readHolder(db, { task: id }))?.username;

	it('is for its owner, when they may take work', async () => {
		const one = await free('Hang the lanterns');
		await mayTakeWork(false);
		expect(await why('developer', 'take_task', { task: one })).toContain('403 Developers');
		await mayTakeWork(true);
		expect(await ask('developer', 'take_task', { task: one })).toMatchObject({
			done: 'taken',
			column: 'doing',
			address: `${SITE}/tasks/${String(one)}`
		});
		// Again changes nothing, and says so.
		expect(await ask('developer', 'take_task', { task: one })).toMatchObject({
			done: 'theirs already',
			column: 'doing'
		});
		const read = await ask('developer', 'read_task', { task: one });
		expect(read.holder).toBe('developer.one');
		expect(read.history).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ what: 'taken', by: 'developer.one', agent: 'Lantern bot' })
			])
		);
		expect(await db.$count(work, eq(work.taskId, one))).toBe(1);
	});

	it('is never one that someone holds, even for a project manager', async () => {
		const one = await free('Light the lanterns');
		await mayTakeWork(false);
		// A project manager takes work whatever the switch says, and so does their agent.
		expect(await why('manager', 'take_task', { task: one })).toBe('fine');
		await mayTakeWork(true);
		for (const role of ['developer', 'founder'] as const) {
			expect(await why(role, 'take_task', { task: one })).toContain('409 manager.one has it');
			expect(await why(role, 'let_go_task', { task: one })).toContain(
				'409 The person you work for'
			);
		}
		expect(await holderOf(one)).toBe('manager.one');
	});

	it('goes to one of two agents that ask at once', async () => {
		const one = await free('Carry the lanterns');
		await mayTakeWork(true);
		const both = await Promise.all([
			why('developer', 'take_task', { task: one }),
			why('manager', 'take_task', { task: one })
		]);
		expect(both.filter((answer) => answer === 'fine')).toHaveLength(1);
		expect(both.filter((answer) => /^409 \w+\.one has it/.test(answer))).toHaveLength(1);
	});

	it('is among what nobody holds, for whoever may take it', async () => {
		const one = await free('Number the lanterns');
		await moveTask(db, { id: ids.manager }, one, { from: 'backlog', to: 'todo' }, NOW);
		const offered = async (role: Role) => {
			const work = await ask(role, 'my_work', {}, false);
			return list(work.free).some((row) => Number(row.task) === one);
		};
		await mayTakeWork(false);
		expect(await offered('developer')).toBe(false);
		for (const role of ['manager', 'founder'] as const) expect(await offered(role)).toBe(true);
		await mayTakeWork(true);
		expect(await offered('developer')).toBe(true);
	});

	it('was given to its owner before: that does not start it', async () => {
		const one = await free('Paint the lanterns');
		const manager = { id: ids.manager, role: 'manager', rights: rightsOf('manager') } as const;
		await giveTo(db, manager, { task: one }, { from: undefined, to: ids.developer }, NOW);
		expect(await ask('developer', 'take_task', { task: one })).toMatchObject({
			done: 'theirs already',
			column: 'backlog'
		});
	});

	it('is the same answer twice when its owner has two agents', async () => {
		const one = await free('Fold the lanterns');
		await mayTakeWork(true);
		const both = await Promise.all(
			[1, 2].map(() => ask('developer', 'take_task', { task: one }).then(({ done }) => done))
		);
		expect(both.toSorted()).toEqual(['taken', 'theirs already']);
	});

	it('is not for a role that holds no work, whatever the founders let it do', async () => {
		const one = await free('Weigh the lanterns');
		await mayTakeWork(true);
		const rights = ['tasks', 'write-api', 'assign'] as const;
		const desk = deskOf('moderator');
		const person = { ...desk.agent.person, rights: [...desk.agent.person.rights, ...rights] };
		await db
			.insert(roleRight)
			.values(rights.map((right) => ({ role: 'moderator' as const, right, has: true })));
		const take = TOOLS.find(({ name }) => name === 'take_task');
		if (!take) throw new Error('No tool');
		const asked = use({ ...desk, agent: { ...desk.agent, person, writes: true } }, take, {
			task: one
		});
		await expect(asked).rejects.toThrow('The role of the person you work for does not hold work.');
		await db.delete(roleRight);
		expect(await holderOf(one)).toBeUndefined();
	});

	it('is let go, and its column stays', async () => {
		const one = await free('Store the lanterns');
		await mayTakeWork(true);
		await ask('developer', 'take_task', { task: one });
		expect(await ask('developer', 'let_go_task', { task: one })).toMatchObject({
			done: 'let go',
			column: 'doing'
		});
		expect(await holderOf(one)).toBeUndefined();
		expect(await why('developer', 'let_go_task', { task: one })).toContain('409');
	});

	it('can be taken back by its owner', async () => {
		const one = await free('Wrap the lanterns');
		await mayTakeWork(true);
		await ask('developer', 'take_task', { task: one });
		const owner = { id: ids.developer, role: 'developer', rights: rightsOf('developer') } as const;
		const done = (await readTask(db, one, owner, NOW))?.done;
		if (!done || !('work' in done)) throw new Error('No Undo');
		expect(await undoWork(db, owner, done.work.id, NOW)).toBe(true);
		expect(await holderOf(one)).toBeUndefined();
		expect((await ask('developer', 'read_task', { task: one })).column).toBe('backlog');
	});

	it('is not one that is over, nor one that is not there', async () => {
		const one = await free('Sell the lanterns');
		await moveTask(db, { id: ids.manager }, one, { from: 'backlog', to: 'done' }, NOW);
		expect(await why('manager', 'take_task', { task: one })).toContain('409 It is done');
		expect(await why('manager', 'take_task', { task: 999_999 })).toContain('404');
		expect(await why('manager', 'let_go_task', { task: 999_999 })).toContain('404');
		expect(await why('resident', 'take_task', { task: one })).toContain('403');
		expect(await why('developer', 'take_task', { task: one }, false)).toContain('403 This token');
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
