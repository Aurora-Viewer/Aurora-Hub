import { beforeAll, beforeEach, expect, it } from 'vitest';
import { rightsOf } from '../roles.ts';
import { MOST_RELATED, type Column } from '../tasks.ts';
import type { Database } from './db/index.ts';
import { person, task, taskLink } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import {
	addRelated,
	findToRelate,
	readRelated,
	readRelatedNumbers,
	relateTasks
} from './related.ts';
import { addTask, moveTask, putTaskBack, readTask, removeTask } from './tasks.ts';

let db: Database;
let clock = Date.now();
/** Each thing happens a moment after the one before. */
const next = () => new Date((clock += 1000));

let dev: { id: string; role: 'developer'; rights: ReturnType<typeof rightsOf> };
let id: number;

beforeAll(async () => {
	db = await openForTests();
	const [one] = await db
		.insert(person)
		.values({
			username: 'dev.test',
			role: 'developer',
			avatarKey: 'c1000000-0000-4000-8000-000000000001'
		})
		.returning({ id: person.id });
	dev = { id: one?.id ?? '', role: 'developer', rights: rightsOf('developer') };
}, 60_000);

beforeEach(async () => {
	await db.delete(task);
	id = await add('Keep the light when the camera turns');
});

const add = (title: string) => addTask(db, dev, title, {}, next());
const move = (about: number, to: Column) =>
	moveTask(db, dev, about, { from: 'backlog', to }, next());
const relatedTo = async (about: number) => (await readRelated(db, about)).map((one) => one.id);

/** That many tasks related to this one, put there at once. */
async function fill(about: number, many: number) {
	const made = await db
		.insert(task)
		.values(Array.from({ length: many }, (_, place) => ({ title: `Number ${String(place)}` })))
		.returning({ id: task.id });
	await db.insert(taskLink).values(made.map((one) => ({ oneId: about, otherId: one.id })));
}

it('shows on both, what is left first', async () => {
	const [check, over] = [await add('Check the shadows'), await add('Old shadows')];
	await move(check, 'check');
	await move(over, 'done');
	const later = await add('Softer shadows');
	expect(await relateTasks(db, id, { add: [over, later, check] })).toBe('done');
	expect(await relatedTo(id)).toEqual([check, later, over]);
	expect(await relatedTo(check)).toEqual([id]);
	expect(await readRelatedNumbers(db, [id, check, later])).toEqual(
		new Map([
			[id, [check, over, later]],
			[check, [id]],
			[later, [id]]
		])
	);
});

it('is one link, whoever makes it and from which side', async () => {
	const other = await add('Check the shadows');
	const both = await Promise.all([
		relateTasks(db, id, { add: [other] }),
		relateTasks(db, other, { add: [id] })
	]);
	expect(both).toEqual(['done', 'done']);
	expect(await db.$count(taskLink)).toBe(1);
	expect(await relateTasks(db, other, { remove: [id] })).toBe('done');
	expect(await relatedTo(id)).toEqual([]);
	// It is gone already: that is what was asked.
	expect(await relateTasks(db, id, { remove: [other] })).toBe('done');
});

it('leaves with a removed task, and comes back with it', async () => {
	const other = await add('Check the shadows');
	await relateTasks(db, id, { add: [other] });
	await removeTask(db, dev, other, next());
	expect(await relatedTo(id)).toEqual([]);
	expect(await readRelatedNumbers(db, [id])).toEqual(new Map());
	expect(await relateTasks(db, other, { add: [id] })).toBe('gone');
	await putTaskBack(db, dev, other, next());
	expect(await relatedTo(id)).toEqual([other]);
});

it('changes nothing when one of them cannot be', async () => {
	const [one, two] = [await add('Check the shadows'), await add('Softer shadows')];
	await relateTasks(db, id, { add: [two] });
	expect(await relateTasks(db, id, { add: [one, 999_999], remove: [two] })).toBe('gone');
	expect(await relateTasks(db, 999_999, { add: [id] })).toBe('gone');
	expect(await relateTasks(db, id, { add: [one, id] })).toBe('itself');
	expect(await relatedTo(id)).toEqual([two]);
});

it('stops at a hundred, counted on both sides', async () => {
	await fill(id, MOST_RELATED);
	const more = await add('One too many');
	expect(await relateTasks(db, id, { add: [more] })).toBe('many');
	expect(await relateTasks(db, more, { add: [id] })).toBe('many');
	expect(await relatedTo(id)).toHaveLength(MOST_RELATED);
	expect(await relatedTo(more)).toEqual([]);
	// One goes and another one comes, at once.
	const [first = 0] = await relatedTo(id);
	expect(await relateTasks(db, id, { add: [more], remove: [first] })).toBe('done');
	expect(await relatedTo(id)).toHaveLength(MOST_RELATED);
});

it('is found by words, a number or an address, without those it has', async () => {
	const [one, two] = [await add('Check the shadows'), await add('Softer shadows')];
	const over = await add('Shadows of old');
	await move(over, 'done');
	await relateTasks(db, id, { add: [one] });
	const found = async (text: string) => (await findToRelate(db, id, text)).map((each) => each.id);
	expect(await found('shadows')).toEqual([two, over]);
	for (const text of [String(two), `#${String(two)}`, `https://hub.example/tasks/${String(two)}`]) {
		expect(await found(text)).toEqual([two]);
	}
	expect(await found(String(id))).toEqual([]);
	expect(await found(String(one))).toEqual([]);
	expect(await found(' ')).toEqual([]);
	// A number can be a word of the title too. The task that has it comes first.
	const said = await add(`Worse since ${String(two)}`);
	expect(await found(String(two))).toEqual([two, said]);
});

it('offers eight at most', async () => {
	for (let count = 0; count < 9; count += 1) await add(`Lantern ${String(count)}`);
	expect(await findToRelate(db, id, 'lantern')).toHaveLength(8);
});

it('can be written on the spot, in the backlog or to check', async () => {
	const check = await addRelated(db, dev, 'Look at it', { column: 'check', to: [id] }, next());
	const later = await addRelated(db, dev, 'Dim it later', { to: [id] }, next());
	expect(await readRelated(db, id)).toMatchObject([
		{ id: check, column: 'check' },
		{ id: later, column: 'backlog' }
	]);
	const made = await readTask(db, Number(check), dev, next());
	expect(made?.history).toMatchObject([{ what: 'made', by: 'dev.test' }]);
});

it('is not written when it cannot be related', async () => {
	await fill(id, MOST_RELATED);
	const before = await db.$count(task);
	expect(await addRelated(db, dev, 'One too many', { to: [id] }, next())).toBe('many');
	expect(await addRelated(db, dev, 'To nothing', { to: [999_999] }, next())).toBe('gone');
	expect(await db.$count(task)).toBe(before);
});
