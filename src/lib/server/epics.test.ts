import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Status } from '../board.ts';
import { rightsOf, type Role } from '../roles.ts';
import type { Column } from '../tasks.ts';
import type { Database } from './db/index.ts';
import { epic, epicItem, label, person, post, task } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import {
	addEpic,
	closeEpic,
	editEpic,
	findForEpic,
	highlightEpic,
	readEpic,
	readEpicNames,
	readEpicOf,
	readEpics,
	reopenEpic,
	setEpic,
	setEpicLabel
} from './epics.ts';
import { addTask, readTaskList, removeTask } from './tasks.ts';

let db: Database;
let turn = 0;

async function newPerson(role: Role) {
	const avatarKey = `d0000000-0000-4000-8000-${String(++turn).padStart(12, '0')}`;
	const username = `${role}${String(turn)}.test`;
	const [one] = await db
		.insert(person)
		.values({ username, role, avatarKey })
		.returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}

let dev: Awaited<ReturnType<typeof newPerson>>;
let manager: Awaited<ReturnType<typeof newPerson>>;
let id: number;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(epic);
	await db.delete(task);
	await db.delete(post);
	await db.update(person).set({ role: 'resident' });
	dev = await newPerson('developer');
	manager = await newPerson('manager');
	id = (await addEpic(db, manager, 'Better shadows')) ?? 0;
});

async function newTask(title: string, column: Column = 'backlog') {
	const made = await addTask(db, dev, title);
	await db.update(task).set({ column }).where(eq(task.id, made));
	return { task: made };
}
async function newPost(title: string, status: Status = 'planned') {
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title, body: 'x', status })
		.returning({ id: post.id });
	return made?.id ?? 0;
}
const put = async (thing: Parameters<typeof setEpic>[2], to: number | undefined = id) =>
	setEpic(db, manager, thing, { from: (await readEpicOf(db, thing))?.id, to });
const page = async (about = id) => {
	const found = await readEpic(db, about);
	if (!found) throw new Error('No such epic');
	return found;
};
const titles = (rows: { title: string }[]) => rows.map(({ title }) => title);

describe('an epic', () => {
	it('is made, changed and closed by who may', async () => {
		expect(await addEpic(db, dev, 'Mine')).toBeUndefined();
		const text = { title: 'x', goal: '', owner: undefined, release: undefined, version: 'first' };
		expect(await editEpic(db, dev, id, text)).toBe('not-theirs');
		expect(await highlightEpic(db, dev, id, true, undefined)).toBe('not-theirs');
		expect(await setEpicLabel(db, dev, id, 1, true)).toBe('gone');
		expect(await closeEpic(db, dev, id, 0)).toBe('not-theirs');
		expect(await reopenEpic(db, dev, id)).toBe('not-theirs');
		expect(await setEpic(db, dev, 1, { from: undefined, to: id })).toBe('not-theirs');
		expect(await page()).toMatchObject({
			title: 'Better shadows',
			goal: '',
			owner: { username: manager.username },
			author: manager.username,
			done: 0,
			total: 0
		});
	});

	it('says what it is for, for whom and for when', async () => {
		const text = {
			title: 'Soft shadows',
			goal: 'Shadows that do not flicker.',
			owner: dev.id,
			release: '1.0',
			version: (await page()).version
		};
		expect(await editEpic(db, manager, id, text)).toBe('done');
		expect(await page()).toMatchObject({
			title: 'Soft shadows',
			goal: 'Shadows that do not flicker.',
			owner: { username: dev.username },
			release: '1.0'
		});
		// The second of two people is told.
		expect(await editEpic(db, manager, id, { ...text, title: 'Shadows' })).toBe('changed');
		const { version } = await page();
		const stranger = await newPerson('resident');
		await editEpic(db, manager, id, { ...text, owner: stranger.id, version });
		expect((await page()).owner).toBeUndefined();
	});

	it('has labels and can matter most', async () => {
		const known = await db.select().from(label).limit(1);
		const [first] = known;
		expect(await setEpicLabel(db, manager, id, first?.id ?? 0, true)).toBe('done');
		expect(await setEpicLabel(db, manager, id, 999_999, true)).toBe('gone');
		await highlightEpic(db, manager, id, true, 'For 1.0');
		await addEpic(db, manager, 'Faster start');
		expect(await readEpics(db)).toMatchObject([
			{ title: 'Better shadows', labels: [first?.name], highlight: { why: 'For 1.0' } },
			{ title: 'Faster start', labels: [], highlight: undefined }
		]);
		await highlightEpic(db, manager, id, false, undefined);
		expect((await page()).highlight).toBeUndefined();
	});
});

describe('what is in an epic', () => {
	it('is in one at most, and is moved by one person at a time', async () => {
		const one = await newTask('Flicker near water');
		const second = (await addEpic(db, manager, 'Water')) ?? 0;
		expect(await put(one)).toBe('done');
		expect(await setEpic(db, manager, one, { from: undefined, to: second })).toBe('changed');
		expect(await put(one, second)).toBe('done');
		expect((await page()).items).toEqual([]);
		expect((await readEpicOf(db, one))?.title).toBe('Water');
		expect(await setEpic(db, manager, one, { from: second, to: 999_999 })).toBe('gone');
		expect(await put(999_999)).toBe('gone');
		const { groups } = await readTaskList(db, dev.id, {
			text: '',
			only: `epic-${String(second)}`,
			rows: 20
		});
		expect(titles(groups.flatMap(({ rows }) => rows))).toEqual(['Flicker near water']);
		expect(await setEpic(db, manager, one, { from: second, to: undefined })).toBe('done');
		expect(await readEpicOf(db, one)).toBeUndefined();
	});

	it('says how far it is, without what was dropped', async () => {
		await put(await newTask('Flicker near water'));
		await put(await newTask('Darker noon', 'done'));
		await put(await newTask('Old idea', 'cancelled'));
		await put(await newPost('Shadows are square', 'released'));
		await put(await newPost('No shadows', 'declined'));
		const gone = await newTask('A mistake');
		await put(gone);
		await removeTask(db, dev, gone.task);
		expect(await page()).toMatchObject({ done: 2, total: 3 });
		// What is left comes first.
		expect((await page()).items.map(({ title, over }) => [title, over])).toEqual([
			['Flicker near water', false],
			['Old idea', true],
			['Darker noon', true],
			['No shadows', true],
			['Shadows are square', true]
		]);
	});

	it('is found by its words, once', async () => {
		await put(await newTask('Shadows near water'));
		await newTask('Shadows at noon');
		await newTask('Shadows of last year', 'done');
		await newPost('Shadows are square');
		await newPost('Shadows are fine', 'declined');
		expect(titles(await findForEpic(db, id, 'shadows'))).toEqual([
			'Shadows at noon',
			'Shadows are square'
		]);
		expect(await findForEpic(db, id, ' ')).toEqual([]);
	});
});

describe('closing an epic', () => {
	it('lets what is not done leave, and brings it back when it is opened again', async () => {
		const [open, done, moved] = [
			await newTask('Flicker near water'),
			await newTask('Darker noon', 'done'),
			await newPost('Shadows are square')
		];
		for (const thing of [open, done, moved]) await put(thing);
		// Someone added one since the page was read.
		expect(await closeEpic(db, manager, id, 1)).toBe('changed');
		expect(await closeEpic(db, manager, id, 2)).toBe('done');
		expect(await readEpicOf(db, open)).toBeUndefined();
		expect(await page()).toMatchObject({ done: 1, total: 1 });
		expect(await readEpicNames(db)).toEqual([]);
		expect(titles(await readEpics(db, true))).toEqual(['Better shadows']);
		expect(await put(open)).toBe('changed');

		const second = (await addEpic(db, manager, 'Water')) ?? 0;
		await put(moved, second);
		expect(await reopenEpic(db, manager, id)).toBe('done');
		expect(titles((await page()).items)).toEqual(['Flicker near water', 'Darker noon']);
		expect((await readEpicOf(db, moved))?.title).toBe('Water');
		expect(await db.$count(epicItem)).toBe(3);
	});
});
