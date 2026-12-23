import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UNDO_LASTS } from '../progress.ts';
import { rightsOf, type Role } from '../roles.ts';
import type { Asked, Verdict } from '../tests.ts';
import type { Database } from './db/index.ts';
import { person, picture, post, task, test } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { makeAgain, type SentPictures } from './pictures.ts';
import { collectData, deleteAccount } from './profile.ts';
import { addTask, removeTask } from './tasks.ts';
import {
	addTest,
	answerTest,
	closeTest,
	countClosedTests,
	countTestsFor,
	editTest,
	hasTests,
	putTestBack,
	readAskable,
	readClosedTests,
	readFailed,
	readRemovedTest,
	readTest,
	readTestDraft,
	readTestPicture,
	readTests,
	readTestsFor,
	removeTest,
	type TestText
} from './tests.ts';

let db: Database;
let turn = 0;
let clock = 0;
/** Each thing happens a moment after the one before. */
const next = () => new Date((clock = Math.max(clock + 1000, Date.now())));

async function newPerson(role: Role) {
	const avatarKey = `b7000000-0000-4000-8000-${String(++turn).padStart(12, '0')}`;
	const username = `${role}${String(turn)}.test`;
	const [one] = await db
		.insert(person)
		.values({ username, role, avatarKey })
		.returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}
type Someone = Awaited<ReturnType<typeof newPerson>>;

let manager: Someone;
let dev: Someone;
let qa: Someone;
let tester: Someone;
let other: Someone;
let resident: Someone;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(test);
	await db.update(person).set({ role: 'resident' });
	manager = await newPerson('manager');
	dev = await newPerson('developer');
	qa = await newPerson('qa');
	tester = await newPerson('tester');
	other = await newPerson('tester');
	resident = await newPerson('resident');
});

const TEXT: TestText = {
	title: 'Try the doors',
	steps: [
		{ text: 'Open one.', expect: 'It opens.' },
		{ text: 'Close it.', expect: '' }
	],
	build: null,
	link: null,
	due: null,
	postId: null,
	groups: [],
	people: []
};
const add = (text: Partial<TestText> = {}) =>
	addTest(db, manager, { ...TEXT, ...text }, undefined, next());

/** The page of a test that is there. */
async function look(id: number, who: Someone = manager) {
	const found = await readTest(db, id, who);
	if (!found) throw new Error('No such test');
	return found;
}
const NO_PICTURES: SentPictures = { added: [], kept: [] };
/** Without the steps they tried, they tried those of now. */
async function answer(
	who: Someone,
	id: number,
	verdict: Verdict,
	{ body = '', pictures = NO_PICTURES, version = '' } = {}
) {
	const steps = version || (await look(id)).version;
	return answerTest(db, who, id, { verdict, body, pictures, version: steps }, next());
}
async function edit(id: number, text: Partial<TestText>, by = manager) {
	const start = await readTestDraft(db, id, by);
	return editTest(db, id, { ...TEXT, ...text }, start?.version ?? '', next());
}
const titles = (rows: { title: string }[]) => rows.map(({ title }) => title);
const whoSays = (asked: Asked[]) =>
	asked.map((one) => ['group' in one ? one.group : one.person.username, one.verdict]);

describe('who sees a test', () => {
	it('is the team that tries things, and whoever it asks', async () => {
		const id = await add({ people: [resident.id] });
		for (const who of [manager, dev, qa, resident]) {
			expect(await readTest(db, id, who), who.role).toBeDefined();
			expect(await hasTests(db, who), who.role).toBe(true);
		}
		expect(await readTest(db, id, tester)).toBeUndefined();
		for (const role of ['resident', 'moderator', 'community'] as const) {
			const stranger = await newPerson(role);
			expect(await readTest(db, id, stranger), role).toBeUndefined();
			expect(await hasTests(db, stranger), role).toBe(false);
		}
		// Their page is there before the first test is.
		expect(await hasTests(db, tester)).toBe(true);
	});

	it('is every tester when the whole group is asked', async () => {
		const id = await add({ groups: ['tester'] });
		expect(await readTest(db, id, tester)).toBeDefined();
		expect(await readTest(db, id, other)).toBeDefined();
		expect(await readTest(db, id, resident)).toBeUndefined();
	});

	it('is nobody else once their role is another one', async () => {
		const id = await add({ groups: ['tester'] });
		expect(await readTest(db, id, { ...tester, role: 'resident', rights: [] })).toBeUndefined();
		// The switch of the developers is off.
		expect(await readTest(db, id, { ...dev, rights: [] })).toBeUndefined();
	});

	it('shows its task to those who manage tasks, and its post while everyone sees it', async () => {
		const about = await addTask(db, manager, 'Doors that open', undefined, next());
		const [made] = await db
			.insert(post)
			.values({ kind: 'problem', title: 'Doors stay shut', body: 'x', authorId: resident.id })
			.returning({ id: post.id });
		const id = await add({ taskId: about, postId: made?.id ?? 0, groups: ['tester'] });
		expect(await look(id)).toMatchObject({
			task: { id: about, title: 'Doors that open' },
			post: { title: 'Doors stay shut' }
		});
		const theirs = await look(id, tester);
		expect([theirs.task, theirs.post?.title]).toEqual([undefined, 'Doors stay shut']);
		expect(titles(await readTestsFor(db, manager, { task: about }))).toEqual(['Try the doors']);
		expect(titles(await readTestsFor(db, dev, { post: made?.id ?? 0 }))).toEqual(['Try the doors']);
		expect(await readTestsFor(db, tester, { post: made?.id ?? 0 })).toEqual([]);
		await removeTask(db, manager, about, next());
		await db
			.update(post)
			.set({ hidden: 'held' })
			.where(eq(post.id, made?.id ?? 0));
		const after = await look(id);
		expect([after.task, after.post]).toEqual([undefined, undefined]);
	});
});

describe('the bench', () => {
	it('begins with what waits for them, by date, and has their answers after it', async () => {
		await add({ title: 'Some day', people: [tester.id] });
		await add({ title: 'Late', due: '2030-02-01', groups: ['tester'] });
		await add({ title: 'Soon', due: '2030-01-01', groups: ['tester'] });
		await add({ title: 'Not theirs', groups: ['qa'] });
		const done = await add({ title: 'Tried', groups: ['tester'] });
		await answer(tester, done, 'passed');
		const { forThem, others } = await readTests(db, tester);
		expect([titles(forThem), titles(others)]).toEqual([['Soon', 'Late', 'Some day'], ['Tried']]);
		expect(await countTestsFor(db, tester)).toBe(3);
		const all = await readTests(db, qa);
		expect(titles(all.forThem)).toEqual(['Not theirs']);
		expect(titles(all.others)).toEqual(['Tried', 'Soon', 'Late', 'Some day']);
	});

	it('counts what was found, and who is still to answer', async () => {
		const id = await add({ people: [resident.id, dev.id], groups: ['tester', 'qa'] });
		const counts = async () => {
			const { others } = await readTests(db, manager);
			const [{ passed, failed, blocked, left } = {}] = others;
			return [passed, failed, blocked, left];
		};
		expect(await counts()).toEqual([0, 0, 0, 4]);
		await answer(tester, id, 'passed');
		await answer(other, id, 'failed');
		await answer(resident, id, 'blocked');
		expect(await counts()).toEqual([1, 1, 1, 2]);
		// The last one counts.
		await answer(other, id, 'passed');
		expect(await counts()).toEqual([2, 0, 1, 2]);
	});

	it('keeps those that are over apart', async () => {
		const id = await add({ groups: ['tester'] });
		expect(await closeTest(db, manager, id, true, next())).toBe(true);
		expect(await closeTest(db, manager, id, true, next())).toBe(false);
		expect(await countTestsFor(db, tester)).toBe(0);
		expect(await readTests(db, tester)).toEqual({ forThem: [], others: [] });
		expect(titles(await readClosedTests(db, tester))).toEqual(['Try the doors']);
		expect(await countClosedTests(db, resident)).toBe(0);
		expect(await look(id, tester)).toMatchObject({
			closed: { by: manager.username },
			mayAnswer: false
		});
		expect(await answer(tester, id, 'passed')).toBe('changed');
		expect(await edit(id, { title: 'Mine' })).toBe('changed');
		await closeTest(db, manager, id, false, next());
		expect(await countTestsFor(db, tester)).toBe(1);
	});
});

describe('an answer', () => {
	it('comes from whoever is asked, and from anyone of the QA team', async () => {
		const id = await add({ people: [tester.id] });
		expect(await answer(tester, id, 'passed')).toBe('done');
		expect(await answer(qa, id, 'failed')).toBe('done');
		expect(await answer(dev, id, 'passed')).toBe('not-theirs');
		expect(await answer(manager, id, 'passed')).toBe('not-theirs');
		expect(await answer(other, id, 'passed')).toBe('gone');
		const { answers, asked } = await look(id, tester);
		expect(answers.map(({ by, verdict, mine }) => [by, verdict, mine])).toEqual([
			[qa.username, 'failed', false],
			[tester.username, 'passed', true]
		]);
		expect(whoSays(asked)).toEqual([[tester.username, 'passed']]);
	});

	it('can change, and only they read it as they typed it', async () => {
		const id = await add({ groups: ['tester'] });
		await answer(tester, id, 'failed', { body: 'It **stays** shut.' });
		await answer(tester, id, 'passed', { body: 'It *opens* now.' });
		const [mine, ...more] = (await look(id, tester)).answers;
		expect(mine).toMatchObject({ verdict: 'passed', typed: 'It *opens* now.' });
		expect(more).toEqual([]);
		expect((await look(id, other)).answers).toMatchObject([{ typed: '', mine: false }]);
	});

	it('speaks for its group as someone who failed first, then someone who passed', async () => {
		const id = await add({ groups: ['tester'] });
		const says = async () => whoSays((await look(id)).asked);
		expect(await says()).toEqual([['tester', undefined]]);
		await answer(tester, id, 'blocked');
		expect(await says()).toEqual([['tester', 'blocked']]);
		await answer(other, id, 'passed');
		expect(await says()).toEqual([['tester', 'passed']]);
		await answer(tester, id, 'failed');
		expect(await says()).toEqual([['tester', 'failed']]);
	});

	it('is about the steps they tried', async () => {
		const id = await add({ people: [tester.id] });
		const { version } = await look(id);
		await answer(tester, id, 'passed');
		// Other words around them change nothing for whoever answered.
		expect(await edit(id, { people: [tester.id], title: 'Try every door' })).toBe('done');
		expect(await look(id)).toMatchObject({ good: true, answers: [{ earlier: false }] });
		expect(await edit(id, { people: [tester.id], steps: [{ text: 'Knock.', expect: '' }] })).toBe(
			'done'
		);
		expect(await look(id)).toMatchObject({
			good: false,
			steps: [{ text: 'Knock.' }],
			answers: [{ earlier: true, verdict: 'passed' }],
			asked: [{ verdict: undefined }]
		});
		expect(await countTestsFor(db, tester)).toBe(1);
		// Their page was open since before.
		expect(await answer(tester, id, 'passed', { version })).toBe('changed');
		expect(await answer(tester, id, 'passed')).toBe('done');
		expect((await look(id)).good).toBe(true);
	});

	it('keeps its pictures for those who see the test', async () => {
		const dot = await makeAgain(
			Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
				'base64'
			)
		);
		if (!dot) throw new Error('No picture');
		const id = await add({ people: [tester.id] });
		await answer(tester, id, 'failed', { pictures: { added: [dot], kept: [] } });
		const [shown] = (await look(id)).answers[0]?.pictures ?? [];
		const read = (who: Someone) => readTestPicture(db, shown?.id ?? '', 'small', who);
		expect(await read(dev)).toBeInstanceOf(Uint8Array);
		expect(await read(tester)).toBeInstanceOf(Uint8Array);
		expect(await read(other)).toBeUndefined();
		// Whoever sent it still has it when others are asked in their place.
		await edit(id, { people: [other.id] });
		expect(await readTest(db, id, tester)).toBeUndefined();
		expect(await read(tester)).toBeInstanceOf(Uint8Array);
		await edit(id, { people: [tester.id] });
		await answer(tester, id, 'failed');
		expect(await db.$count(picture, eq(picture.id, shown?.id ?? ''))).toBe(0);
	});
});

describe('all good', () => {
	const good = async (id: number) => (await look(id)).good;

	it('needs everyone asked by name, and one of each group', async () => {
		const id = await add({ people: [dev.id, resident.id], groups: ['tester', 'qa'] });
		for (const who of [dev, resident, tester]) {
			await answer(who, id, 'passed');
			expect(await good(id)).toBe(false);
		}
		await answer(qa, id, 'passed');
		expect(await good(id)).toBe(true);
	});

	it('is not there while someone failed, asked or not', async () => {
		const id = await add({ people: [tester.id] });
		await answer(tester, id, 'passed');
		await answer(qa, id, 'failed');
		expect(await good(id)).toBe(false);
		await answer(qa, id, 'blocked');
		expect(await good(id)).toBe(true);
		await answer(tester, id, 'blocked');
		expect(await good(id)).toBe(false);
	});
});

describe('changing a test', () => {
	it('never loses what someone else wrote', async () => {
		const id = await add({ groups: ['tester'] });
		const mine = await readTestDraft(db, id, manager);
		expect(mine?.draft).toMatchObject({ title: 'Try the doors', groups: ['tester'], people: [] });
		await edit(id, { title: 'Theirs', groups: ['tester'] });
		expect(await editTest(db, id, TEXT, mine?.version ?? '', next())).toBe('changed');
		expect((await look(id)).title).toBe('Theirs');
	});

	it('keeps its task when whoever changes it does not see tasks', async () => {
		const about = await addTask(db, manager, 'Doors that open', undefined, next());
		const id = await add({ taskId: about, groups: ['tester'] });
		await edit(id, { groups: ['tester'] });
		expect((await look(id)).task?.id).toBe(about);
		await edit(id, { groups: ['tester'], taskId: null });
		expect((await look(id)).task).toBeUndefined();
		await db.delete(task).where(eq(task.id, about));
	});

	it('asks others, and those who stay were asked when they were', async () => {
		const id = await add({ people: [tester.id], groups: ['qa'] });
		const when = () =>
			db.query.testAsk
				.findMany({ where: (ask, { eq }) => eq(ask.testId, id) })
				.then((rows) =>
					rows
						.map((one) => [one.personId ?? one.role, one.createdAt.getTime()] as const)
						.sort(([, a], [, b]) => a - b)
				);
		const before = new Map(await when());
		await edit(id, { people: [tester.id, other.id] });
		const [first, last] = await when();
		expect(first).toEqual([tester.id, before.get(tester.id)]);
		expect(last?.[0]).toBe(other.id);
	});

	it('is taken away from everyone, and can come back for an hour', async () => {
		const id = await add({ people: [tester.id] });
		await answer(tester, id, 'passed');
		const at = next();
		expect(await removeTest(db, manager, id, at)).toBe(true);
		expect(await removeTest(db, manager, id, at)).toBe(false);
		expect(await readTest(db, id, manager)).toBeUndefined();
		expect(await readTests(db, manager)).toEqual({ forThem: [], others: [] });
		expect(await readRemovedTest(db, manager.id, id, at)).toEqual({ id, title: 'Try the doors' });
		expect(await readRemovedTest(db, dev.id, id, at)).toBeUndefined();
		expect(await putTestBack(db, dev, id, at)).toBe(false);
		expect(await putTestBack(db, manager, id, new Date(at.getTime() + UNDO_LASTS + 1))).toBe(false);
		expect(await putTestBack(db, manager, id, at)).toBe(true);
		expect((await look(id)).answers).toHaveLength(1);
	});
});

it('offers the testers and the QA team, and those that were asked by name', async () => {
	const names = async (asked?: string[]) =>
		(await readAskable(db, asked)).map(({ username }) => username);
	const both = [tester, other, qa].map(({ username }) => username).sort();
	expect(await names()).toEqual(both);
	expect(await names([resident.id])).toEqual([...both, resident.username].sort());
});

it('gives a report its steps, and what they said, to those who see the test', async () => {
	const id = await add({ people: [tester.id] });
	await answer(tester, id, 'failed', { body: 'It **stays** shut.' });
	expect(await readFailed(db, id, tester)).toEqual({
		steps: '1. Open one.\n2. Close it.',
		body: 'It **stays** shut.'
	});
	expect((await readFailed(db, id, manager))?.body).toBe('');
	expect(await readFailed(db, id, other)).toBeUndefined();
});

it('is in what someone gets of theirs, without the names of the others', async () => {
	const id = await add({ people: [tester.id] });
	await answer(tester, id, 'failed', { body: 'It stays shut.' });
	await answer(qa, id, 'passed', { body: 'Not theirs.' });
	const about = { title: 'Try the doors', address: `https://hub.example/tests/${String(id)}` };
	const theirs = await collectData(db, tester.id, 'https://hub.example');
	expect(theirs).toMatchObject({
		tests: [],
		answersToTests: [{ on: about, answer: 'failed', body: 'It stays shut.' }]
	});
	expect(await collectData(db, manager.id, 'https://hub.example')).toMatchObject({
		tests: [{ ...about, steps: TEXT.steps }]
	});
	expect(JSON.stringify(theirs)).not.toMatch(manager.username);
});

it('keeps the answers of a deleted account, without a name', async () => {
	const id = await add({ people: [tester.id], groups: ['tester'] });
	await answer(tester, id, 'failed', { body: 'It stays shut.' });
	expect(await deleteAccount(db, tester.id)).toBe(true);
	const { answers, asked } = await look(id);
	expect(answers).toMatchObject([{ by: null, verdict: 'failed' }]);
	expect(whoSays(asked)).toEqual([['tester', 'failed']]);
	expect(await deleteAccount(db, manager.id)).toBe(true);
	expect(await readTest(db, id, dev)).toMatchObject({ author: null, title: 'Try the doors' });
});
