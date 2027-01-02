import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UNDO_LASTS } from '../progress.ts';
import { rightsOf, type Role } from '../roles.ts';
import type { Column, Priority } from '../tasks.ts';
import { readActivity } from './activity.ts';
import { REMOVED_LASTS } from './comments.ts';
import type { Database } from './db/index.ts';
import { label, person, picture, post, roleRight, setting, task } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { giveTo, highlight, undoWork } from './giving.ts';
import { makeAgain } from './pictures.ts';
import { collectData } from './profile.ts';
import {
	addTask,
	addTaskComment,
	editTask,
	editTaskComment,
	linkTask,
	moveTask,
	putTaskBack,
	putTaskCommentBack,
	readRemoved,
	readTask,
	readTaskBoard,
	readTaskList,
	readTaskPicture,
	readTasksFor,
	removeTask,
	removeTaskComment,
	setPriority,
	setTaskLabel,
	undoMove
} from './tasks.ts';
import { readHolder, readMyWork, readTaskRoles, readWorkers, setTaking } from './work.ts';

let db: Database;
let turn = 0;
let clock = 0;
/** Each thing happens a moment after the one before. */
const next = () => new Date((clock = Math.max(clock + 1000, Date.now())));
const TOO_LATE = UNDO_LASTS + 1000;

async function newPerson(role: Role) {
	const avatarKey = `c0000000-0000-4000-8000-${String(++turn).padStart(12, '0')}`;
	const username = `${role}${String(turn)}.test`;
	const [one] = await db
		.insert(person)
		.values({ username, role, avatarKey })
		.returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}
type Someone = Awaited<ReturnType<typeof newPerson>>;

let dev: Someone;
let other: Someone;
let manager: Someone;
let id: number;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(task);
	await db.delete(post);
	await db.delete(roleRight);
	await db.delete(setting).where(eq(setting.name, 'take-work'));
	await db.update(person).set({ role: 'resident' });
	dev = await newPerson('developer');
	other = await newPerson('developer');
	manager = await newPerson('manager');
	id = await add('Shadows flicker near water');
});

const add = (title: string, by = dev) => addTask(db, by, title, undefined, next());
const page = async (who = dev, about = id, now = next()) => {
	const found = await readTask(db, about, who, now);
	if (!found) throw new Error('No such task');
	return found;
};
const columnOf = async (about = id) => (await page(dev, about)).column;
const move = async (to: Column, by = dev, about = id) =>
	moveTask(db, by, about, { from: await columnOf(about), to }, next());
const give = async (by: Someone, to: Someone | undefined, about = id) =>
	giveTo(
		db,
		by,
		{ task: about },
		{ from: (await readHolder(db, { task: about }))?.id, to: to?.id },
		next()
	);
const holderOf = async (about = id) => (await readHolder(db, { task: about }))?.username;
const matters = async (priority: Priority, about: number) =>
	setPriority(db, manager, about, { from: undefined, to: priority });
const titles = (rows: { title: string }[]) => rows.map(({ title }) => title);
const find = async (text: string, only = '', me = dev) =>
	(await readTaskList(db, me.id, { text, only, rows: 20 })).groups.flatMap(({ rows }) =>
		titles(rows)
	);

describe('a task', () => {
	it('starts in the backlog, with nothing but its title', async () => {
		expect(await page()).toMatchObject({
			title: 'Shadows flicker near water',
			column: 'backlog',
			priority: null,
			holder: undefined,
			labels: [],
			author: dev.username,
			done: undefined,
			history: [{ what: 'made', by: dev.username }]
		});
	});

	it('goes from one column to another, and back for whoever moved it', async () => {
		expect(await move('check')).toBe('done');
		const { done, history } = await page();
		expect(done).toMatchObject({ column: 'check' });
		expect(history.map(({ what }) => what)).toEqual(['moved', 'made']);
		const step = done && 'step' in done ? done.step : 0;
		// Nobody else can take it back, and not after an hour.
		expect((await page(other)).done).toBeUndefined();
		expect(await undoMove(db, other, id, step, next())).toBe(false);
		const late = new Date(clock + TOO_LATE);
		expect((await page(dev, id, late)).done).toBeUndefined();
		expect(await undoMove(db, dev, id, step, late)).toBe(false);
		expect(await undoMove(db, dev, id, step, next())).toBe(true);
		expect(await columnOf()).toBe('backlog');
		// Where it was made is not a move.
		expect((await page()).done).toBeUndefined();
	});

	it('is moved by one person at a time: the second one is told', async () => {
		const both = await Promise.all([
			moveTask(db, dev, id, { from: 'backlog', to: 'todo' }, next()),
			moveTask(db, other, id, { from: 'backlog', to: 'cancelled' }, next())
		]);
		expect(both.sort()).toEqual(['changed', 'done']);
	});

	it('keeps the words of the first of two people who change its text', async () => {
		const { version } = await page();
		const mine = { title: 'Shadows flicker', body: 'Near **water** only.', version };
		expect(await editTask(db, id, mine, next())).toBe('done');
		const theirs = { title: 'Shadows', body: 'Everywhere.', version };
		expect(await editTask(db, id, theirs, next())).toBe('changed');
		const now = await page();
		expect(now).toMatchObject({ title: 'Shadows flicker', typed: 'Near **water** only.' });
		expect(await editTask(db, id, { ...theirs, version: now.version }, next())).toBe('done');
	});

	it('has a priority, for who may say it', async () => {
		const wanted = { from: undefined, to: 'high' } as const;
		expect(await setPriority(db, dev, id, wanted)).toBe('not-theirs');
		expect(await setPriority(db, manager, id, wanted)).toBe('done');
		expect(await setPriority(db, manager, id, { from: undefined, to: 'low' })).toBe('changed');
		expect((await page()).priority).toBe('high');
	});

	it('has the labels of the posts', async () => {
		const known = await db.select().from(label);
		const [render, fix] = ['render', 'fix'].map((name) => known.find((one) => one.name === name));
		expect(await setTaskLabel(db, dev, id, render?.id ?? 0, true)).toBe('done');
		expect(await setTaskLabel(db, dev, id, fix?.id ?? 0, true)).toBe('done');
		expect(await setTaskLabel(db, dev, id, 999_999, true)).toBe('gone');
		expect((await page()).labels).toEqual(['fix', 'render']);
		await setTaskLabel(db, dev, id, fix?.id ?? 0, false);
		expect((await page()).labels).toEqual(['render']);
	});

	it('is tied to a post that everyone sees', async () => {
		const [made] = await db
			.insert(post)
			.values({ kind: 'idea', title: 'Softer shadows', body: 'x' })
			.returning({ id: post.id });
		const about = made?.id ?? 0;
		expect(await linkTask(db, id, { from: undefined, to: 999_999 })).toBe('gone');
		expect(await linkTask(db, id, { from: undefined, to: about })).toBe('done');
		expect(await linkTask(db, id, { from: undefined, to: about })).toBe('changed');
		expect((await page()).post).toMatchObject({ id: about, kind: 'idea', title: 'Softer shadows' });
		expect(titles(await readTasksFor(db, about))).toEqual(['Shadows flicker near water']);
		await db.update(post).set({ hidden: 'rejected' }).where(eq(post.id, about));
		expect((await page()).post).toBeUndefined();
	});

	it('is removed, and put back within the hour by whoever removed it', async () => {
		expect(await removeTask(db, dev, id, next())).toBe(true);
		expect(await readTask(db, id, dev)).toBeUndefined();
		expect(await find('')).toEqual([]);
		expect(await moveTask(db, dev, id, { from: 'backlog', to: 'todo' })).toBe('gone');
		expect(await readRemoved(db, other.id, id, next())).toBeUndefined();
		expect(await putTaskBack(db, other, id, next())).toBe(false);
		expect(await readRemoved(db, dev.id, id, next())).toMatchObject({ id });
		expect(await putTaskBack(db, dev, id, new Date(clock + TOO_LATE))).toBe(false);
		expect(await putTaskBack(db, dev, id, next())).toBe(true);
		expect(await columnOf()).toBe('backlog');
	});
});

describe('the work on a task', () => {
	it('is given by who may, to who manages tasks', async () => {
		expect(await give(dev, other)).toBe('not-theirs');
		expect(await give(manager, await newPerson('moderator'))).toBe('changed');
		expect(await give(manager, other)).toBe('done');
		expect(await holderOf()).toBe(other.username);
		// Being given one is not starting it.
		expect(await columnOf()).toBe('backlog');
	});

	it('is for the roles that the founders let into the tasks', async () => {
		await db.insert(roleRight).values({ role: 'developer', right: 'tasks', has: false });
		expect(await readTaskRoles(db)).toEqual(['manager', 'founder']);
		expect(await give(manager, dev)).toBe('changed');
		expect((await page(manager)).workers?.map(({ username }) => username)).toEqual([
			manager.username
		]);
		expect(
			await giveTo(
				db,
				{ ...dev, rights: ['assign'] },
				{ task: id },
				{ from: undefined, to: dev.id }
			)
		).toBe('not-theirs');
	});

	it('is started by whoever takes it, and one Undo takes both back', async () => {
		expect(await give(dev, dev)).toBe('not-theirs');
		await setTaking(db, manager, true);
		expect((await page()).mayTake).toBe(true);
		expect(await give(dev, dev)).toBe('done');
		expect(await page()).toMatchObject({ column: 'doing', mine: true });
		const { done } = await page();
		if (!done || !('work' in done)) throw new Error('Nothing to take back');
		expect(done.work.what).toBe('taken');
		expect(await undoWork(db, dev, done.work.id, next())).toBe(true);
		expect(await page()).toMatchObject({ column: 'backlog', holder: undefined });
	});

	it('says which agent took it, in its history and in the activity log', async () => {
		await setTaking(db, manager, true);
		const agent = { ...dev, via: 'Forge' };
		await giveTo(db, agent, { task: id }, { from: undefined, to: dev.id }, next());
		const { history } = await page();
		expect(history.slice(0, 2)).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ what: 'taken', by: dev.username, via: 'Forge' }),
				expect.objectContaining({ what: 'moved', column: 'doing', via: 'Forge' })
			])
		);
		const { rows } = await readActivity(db, 20);
		expect(rows.find((row) => row.deed.is === 'taken')).toMatchObject({ via: 'Forge' });
	});

	it('is over once it is done, and theirs again when it is opened again', async () => {
		await give(manager, dev);
		await highlight(db, manager, { task: id }, true, 'Everyone sees it', next());
		expect((await page()).highlight).toEqual({ why: 'Everyone sees it' });
		await move('done');
		expect(await holderOf()).toBeUndefined();
		expect(await give(manager, other)).toBe('changed');
		await move('check');
		expect(await holderOf()).toBe(dev.username);
		// It was done: what mattered most does not come back by itself.
		expect((await page()).highlight).toBeUndefined();
		await move('cancelled');
		await move('todo');
		expect(await holderOf()).toBeUndefined();
	});

	it('is counted with the posts', async () => {
		const [made] = await db
			.insert(post)
			.values({ kind: 'problem', title: 'Slow doors', body: 'x', status: 'planned' })
			.returning({ id: post.id });
		await give(manager, dev);
		await giveTo(db, manager, made?.id ?? 0, { from: undefined, to: dev.id }, next());
		const workers = await readWorkers(db, manager.id);
		expect(workers.find((one) => one.id === dev.id)?.holds).toBe(2);
		await highlight(db, manager, { task: id }, true, undefined, next());
		const { mine } = await readMyWork(db, dev, 20);
		expect(mine?.map(({ kind, title }) => [kind, title])).toEqual([
			['task', 'Shadows flicker near water'],
			['problem', 'Slow doors']
		]);
		// Who does not manage tasks gets none of them.
		const without = { ...dev, rights: dev.rights.filter((right) => right !== 'tasks') };
		expect((await readMyWork(db, without, 20)).mine).toHaveLength(1);
	});

	it('waits for someone in "To do", and not in the backlog', async () => {
		const urgent = await add('Crash at login');
		await matters('urgent', urgent);
		const free = async () => titles((await readMyWork(db, manager, 20)).free?.rows ?? []);
		expect(await free()).toEqual([]);
		await move('todo');
		await move('todo', dev, urgent);
		expect(await free()).toEqual(['Crash at login', 'Shadows flicker near water']);
	});
});

describe('the lists of tasks', () => {
	it('have what matters most first, and what is over last', async () => {
		const low = await add('Rename a menu');
		const urgent = await add('Crash at login');
		const marked = await add('Voice stops after a teleport');
		await matters('low', low);
		await matters('urgent', urgent);
		await highlight(db, manager, { task: marked }, true, undefined, next());
		const board = await readTaskBoard(db, dev.id, { text: '', only: '' });
		expect(board.map(({ column, total }) => [column, total])).toEqual([
			['backlog', 4],
			['todo', 0],
			['doing', 0],
			['check', 0],
			['done', 0]
		]);
		expect(titles(board[0]?.rows ?? [])).toEqual([
			'Voice stops after a teleport',
			'Crash at login',
			'Rename a menu',
			'Shadows flicker near water'
		]);
		await move('done', dev, low);
		await move('done', dev, marked);
		await move('doing', dev, urgent);
		const { groups, more } = await readTaskList(db, dev.id, { text: '', only: '', rows: 3 });
		expect(more).toBe(true);
		expect(groups.map(({ column, rows, total }) => [column, titles(rows), total])).toEqual([
			['doing', ['Crash at login'], 1],
			['backlog', ['Shadows flicker near water'], 1],
			['done', ['Voice stops after a teleport'], 2]
		]);
	});

	it('are searched by words, by who, by label and by column', async () => {
		const voice = await add('Voice stops after a teleport');
		await editTask(
			db,
			voice,
			{ title: 'Voice stops', body: 'After a 100% teleport', version: 'first' },
			next()
		);
		await give(manager, dev, voice);
		expect(await find('100% voice')).toEqual(['Voice stops']);
		expect(await find('0%')).toEqual(['Voice stops']);
		expect(await find('', 'me')).toEqual(['Voice stops']);
		expect(await find('', 'me', other)).toEqual([]);
		expect(await find('', `who-${dev.id}`, other)).toEqual(['Voice stops']);
		expect(await find('', 'nobody')).toEqual(['Shadows flicker near water']);
		expect(await find('', 'backlog')).toHaveLength(2);
		expect(await find('', 'done')).toEqual([]);
		const [first] = await db.select().from(label).limit(1);
		await setTaskLabel(db, dev, voice, first?.id ?? 0, true);
		expect(await find('', `label-${String(first?.id)}`)).toEqual(['Voice stops']);
	});
});

describe('the comments of a task', () => {
	const said = async (who = dev) => (await page(who)).said;
	const own = async (by = dev) => ({ task: id, id: (await said())[0]?.id ?? 0, by });

	it('are changed and removed by their author only', async () => {
		expect(await addTaskComment(db, dev, id, 'Seen on **two** cards.', [], next())).toBe(true);
		expect(await addTaskComment(db, dev, 999_999, 'Nowhere')).toBe(false);
		expect(await said(other)).toMatchObject([{ author: dev.username, mine: false, typed: '' }]);
		expect(await editTaskComment(db, await own(other), 'No')).toBe(false);
		expect(await editTaskComment(db, await own(), 'Seen on three cards.')).toBe(true);
		expect(await said()).toMatchObject([{ typed: 'Seen on three cards.', edited: true }]);
		expect((await page()).comments).toBe(1);
		expect(await removeTaskComment(db, await own(other))).toBe(false);
		const mine = await own();
		expect(await removeTaskComment(db, mine, next())).toBe(true);
		expect(await said(other)).toEqual([]);
		expect(await said()).toMatchObject([{ removed: true, written: [], typed: '' }]);
		expect(await putTaskCommentBack(db, mine, new Date(clock + REMOVED_LASTS + 1000))).toBe(false);
		expect(await putTaskCommentBack(db, mine, next())).toBe(true);
		expect(await said(other)).toHaveLength(1);
	});

	it('have the names of those they tell in bold, and no other', async () => {
		const qa = await newPerson('qa');
		const text = `@${dev.username}, and @${qa.username} or @nobody`;
		await addTaskComment(db, other, id, text, [], next());
		const [one] = await said();
		const bold = { kind: 'bold', inside: [{ kind: 'text', text: `@${dev.username}` }] };
		const rest = { kind: 'text', text: `, and @${qa.username} or @nobody` };
		expect(one?.written).toEqual([{ kind: 'paragraph', inside: [bold, rest] }]);
		// Not any more once the founders close the tasks to them.
		await db.insert(roleRight).values({ role: 'developer', right: 'tasks', has: false });
		expect(JSON.stringify((await said(manager))[0]?.written)).not.toContain('bold');
	});

	it('have pictures, for who manages tasks', async () => {
		const dot = await makeAgain(
			Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
				'base64'
			)
		);
		if (!dot) throw new Error('No picture');
		await addTaskComment(db, dev, id, '', [dot], next());
		const [{ pictures: [shown] = [] } = {}] = await said();
		expect(await db.$count(picture, eq(picture.id, shown?.id ?? ''))).toBe(1);
		const read = (who: Someone) => readTaskPicture(db, shown?.id ?? '', 'small', who);
		expect(await read(other)).toBeInstanceOf(Uint8Array);
		expect(await read(await newPerson('moderator'))).toBeUndefined();
		await removeTask(db, dev, id);
		expect(await read(other)).toBeUndefined();
	});
});

it('is in what someone gets of theirs, without the names of the others', async () => {
	await giveTo(db, manager, { task: id }, { from: undefined, to: dev.id }, next());
	await addTaskComment(db, dev, id, 'Seen in the log.', [], next());
	await addTaskComment(db, other, id, 'Not theirs.', [], next());
	const gone = await add('Written by mistake');
	await removeTask(db, dev, gone, next());
	const theirs = await collectData(db, dev.id, 'https://hub.example');
	const about = {
		title: 'Shadows flicker near water',
		address: `https://hub.example/tasks/${String(id)}`
	};
	expect(theirs).toMatchObject({
		tasks: [about],
		commentsOnTasks: [{ on: about, body: 'Seen in the log.' }],
		work: [{ ...about, what: 'assigned' }]
	});
	expect(JSON.stringify(theirs)).not.toMatch(manager.username);
});
