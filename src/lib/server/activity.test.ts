import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { rightsOf, type Holder } from '../roles.ts';
import { readActivity } from './activity.ts';
import type { Database } from './db/index.ts';
import { change, crash, epic, person, post, task, test } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { addEpic, closeEpic, reopenEpic } from './epics.ts';
import { giveTo } from './giving.ts';
import { setRole } from './members.ts';
import { decideHeld, keepApart, mergePosts, undoDecision } from './moderation.ts';
import { addPost } from './posting.ts';
import { setSetting } from './settings.ts';
import { moveTo, postUpdate } from './steps.ts';
import { addTask, moveTask, removeTask, undoMove } from './tasks.ts';
import { addTest, closeTest, putTestBack, removeTest } from './tests.ts';

let db: Database;
let turn = 0;
let ada: Holder & { id: string };
let minute = 0;
/** Each thing a minute after the one before. */
const next = () => new Date(Date.UTC(2026, 5, 15, 12, ++minute));

async function newPerson(role: 'founder' | 'resident' = 'founder') {
	const [made] = await db
		.insert(person)
		.values({ username: `log${String(++turn)}.test`, avatarKey: crypto.randomUUID(), role })
		.returning({ id: person.id });
	return { id: made?.id ?? '', rights: rightsOf(role) };
}
const write = (title: string, held = false) =>
	addPost(db, ada.id, { kind: 'problem', title, body: 'x', steps: '', viewer: '', why: '' }, [], {
		held
	});

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(post);
	await db.delete(crash);
	await db.delete(change);
	await db.delete(task);
	await db.delete(epic);
	await db.delete(test);
	ada = await newPerson();
});

const deeds = async (rows = 20) => (await readActivity(db, rows)).rows.map(({ deed }) => deed);

it('has everything the team did, the newest first', async () => {
	const [waits, refused] = [await write('Waits', true), await write('Refused', true)];
	const [one, two] = [await write('One'), await write('Two')];
	await decideHeld(db, ada, waits, 'publish', next());
	await decideHeld(db, ada, refused, 'reject', next());
	await moveTo(db, 'problems', one, ada, { from: 'new', to: 'review' }, next());
	await postUpdate(db, 'problems', one, ada.id, 'We found it.', next());
	await setSetting(db, ada, 'hold-days', 14, next());
	await keepApart(db, ada, two, waits, next());
	const merged = await mergePosts(db, ada, two, one, next());
	expect(await deeds()).toMatchObject([
		{ is: 'merge', post: { title: 'Two' }, other: { title: 'One' }, undone: false },
		{ is: 'separate', post: { title: 'Two' }, other: { title: 'Waits' } },
		{ is: 'setting', name: 'hold-days', before: 7, after: 14 },
		{ is: 'update', post: { title: 'One' } },
		{ is: 'status', status: 'review', post: { title: 'One' } },
		{ is: 'reject', post: { title: 'Refused' } },
		{ is: 'publish', post: { title: 'Waits' } }
	]);
	await undoDecision(db, ada, merged?.id ?? 0, next());
	expect((await deeds(1))[0]).toMatchObject({ is: 'merge', undone: true });
});

it('stops where it is asked to, and says that it goes on', async () => {
	const id = await write('One');
	for (const text of ['a', 'b', 'c']) await postUpdate(db, 'problems', id, ada.id, text, next());
	expect(await readActivity(db, 2)).toMatchObject({ rows: [{}, {}], more: true });
	expect(await readActivity(db, 3)).toMatchObject({ rows: [{}, {}, {}], more: false });
});

it('has the tests written, closed and removed', async () => {
	const by = await newPerson();
	const text = {
		title: 'Open every door',
		steps: [{ text: 'Open one.', expect: '' }],
		build: null,
		link: null,
		due: null,
		postId: null,
		groups: ['tester' as const],
		people: []
	};
	const id = await addTest(db, by, text, undefined, next());
	await closeTest(db, by, id, true, next());
	const about = { test: { id, title: 'Open every door', removed: false } };
	expect(await deeds(2)).toEqual([
		{ is: 'test-closed', ...about },
		{ is: 'test-made', ...about }
	]);
	const removed = next();
	await removeTest(db, by, id, removed);
	expect((await deeds(1))[0]).toMatchObject({ is: 'test-removed', test: { removed: true } });
	// What was undone was not done.
	await putTestBack(db, by, id, removed);
	await closeTest(db, by, id, false, next());
	expect(await deeds(1)).toEqual([{ is: 'test-made', ...about }]);
});

it('has the tasks made, given, over and removed, and not every small move', async () => {
	const by = { ...ada, role: 'founder' as const };
	const id = await addTask(db, by, 'Count the doors', undefined, next());
	await giveTo(db, by, { task: id }, { from: undefined, to: ada.id }, next());
	await moveTask(db, by, id, { from: 'doing', to: 'check' }, next());
	await moveTask(db, by, id, { from: 'check', to: 'done' }, next());
	const about = { task: { id, title: 'Count the doors', removed: false } };
	expect(await deeds()).toMatchObject([
		{ is: 'task-moved', column: 'done', undone: false, ...about },
		{ is: 'taken', undone: false, ...about },
		{ is: 'task-made', ...about }
	]);
	const [newest] = await db.query.taskStep.findMany({ orderBy: (step, { desc }) => desc(step.id) });
	await undoMove(db, by, id, newest?.id ?? 0, next());
	expect((await deeds(1))[0]).toMatchObject({ is: 'task-moved', undone: true });
	await removeTask(db, by, id, next());
	expect((await deeds(1))[0]).toMatchObject({ is: 'task-removed', task: { removed: true } });
});

it('has the epics made and closed', async () => {
	const id = (await addEpic(db, ada, 'Doors that open', next())) ?? 0;
	await closeEpic(db, ada, id, 0, next());
	expect(await deeds()).toMatchObject([
		{ is: 'epic-closed', epic: { title: 'Doors that open' } },
		{ is: 'epic-made', epic: { id } }
	]);
	await reopenEpic(db, ada, id);
	expect(await deeds()).toMatchObject([{ is: 'epic-made' }]);
});

it('keeps what someone did once their account is gone, without a name', async () => {
	const nova = await newPerson('resident');
	await setRole(db, ada, nova.id, 'qa', next());
	await db.delete(person).where(eq(person.id, nova.id));
	await db.delete(person).where(eq(person.id, ada.id));
	expect((await readActivity(db, 5)).rows).toMatchObject([
		{ who: null, deed: { is: 'role', username: null, before: 'resident', after: 'qa' } }
	]);
});

it('leaves out what this version of the hub does not know', async () => {
	await db.insert(change).values([
		{ what: 'right', role: 'qa', name: 'fly', before: 'no', after: 'yes' },
		{ what: 'setting', name: 'colour', before: '1', after: '2' }
	]);
	expect(await deeds()).toEqual([]);
});
