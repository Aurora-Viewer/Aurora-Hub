import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TaskWhat } from '../bell.ts';
import { rightsOf, type Role } from '../roles.ts';
import { markAllRead, readWholeBell } from './bell.ts';
import type { Database } from './db/index.ts';
import { person, task } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { giveTo, highlight, undoWork } from './giving.ts';
import { markTaskRead, readTaskNews } from './task-news.ts';
import { addTask, addTaskComment, readTask, removeTask, removeTaskComment } from './tasks.ts';
import { readDone } from './work.ts';

let db: Database;
let turn = 0;
let clock = 0;
/** Each thing happens a moment after the one before. */
const next = () => new Date((clock = Math.max(clock + 1000, Date.now())));

async function newPerson(role: Role) {
	const avatarKey = `e0000000-0000-4000-8000-${String(++turn).padStart(12, '0')}`;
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
	[dev, other, manager] = [
		await newPerson('developer'),
		await newPerson('developer'),
		await newPerson('manager')
	];
	id = await addTask(db, manager, 'Shadows flicker', undefined, next());
});

const give = (from: Someone | undefined, to: Someone | undefined, by = manager) =>
	giveTo(db, by, { task: id }, { from: from?.id, to: to?.id }, next());
const say = (by: Someone, body = 'Found it.') => addTaskComment(db, by, id, body, [], next());
const news = async (who: Someone): Promise<TaskWhat[]> =>
	(await readTaskNews(db, who)).flatMap((one) => one.news);

describe('the news of a task', () => {
	it('tells who it was given to, and why it matters', async () => {
		await give(undefined, dev);
		await highlight(db, manager, { task: id }, true, 'People leave.', next());
		expect(await readTaskNews(db, dev)).toMatchObject([
			{
				kind: 'task',
				id,
				title: 'Shadows flicker',
				unread: true,
				news: [{ what: 'assigned' }, { what: 'highlighted', why: 'People leave.' }]
			}
		]);
		expect(await news(manager)).toEqual([]);
		expect(await news(other)).toEqual([]);
	});

	it('says nothing of what someone did themselves', async () => {
		await give(undefined, manager);
		await highlight(db, manager, { task: id }, true, undefined, next());
		await say(manager);
		expect(await news(manager)).toEqual([]);
	});

	it('tells whoever has it or wrote it what others say about it', async () => {
		await say(other, 'Before they had it.');
		await give(undefined, dev);
		await say(other);
		await say(other, 'And here is why.');
		const commented = { what: 'commented', by: other.username };
		expect(await news(dev)).toEqual([{ what: 'assigned' }, { ...commented, count: 2 }]);
		expect(await news(manager)).toEqual([{ ...commented, count: 3 }]);
		expect(await news(other)).toEqual([]);
	});

	it('tells whoever is named in a comment, whose ever the task is', async () => {
		await say(other, `@${dev.username.toUpperCase()}, can you look?`);
		expect(await readTaskNews(db, dev)).toMatchObject([
			{ id, title: 'Shadows flicker', unread: true, news: [{ what: 'named', by: other.username }] }
		]);
		// Whoever wrote the task hears of a comment, as before.
		expect(await news(manager)).toEqual([{ what: 'commented', by: other.username, count: 1 }]);
		expect(await news(other)).toEqual([]);
		// Nobody tells themselves.
		await say(dev, `I am @${dev.username}.`);
		expect(await news(dev)).toEqual([{ what: 'named', by: other.username }]);
	});

	it('says the most important first when there is more', async () => {
		await give(undefined, dev);
		await say(other);
		await say(other, `And @${dev.username}?`);
		const named = { what: 'named', by: other.username };
		expect(await news(dev)).toEqual([{ what: 'assigned' }, named]);
		await markTaskRead(db, dev.id, id, next());
		await say(other, `@${dev.username}!`);
		await say(manager);
		expect(await news(dev)).toEqual([named, { what: 'commented', by: manager.username, count: 1 }]);
	});

	it('tells nobody whose name only starts like that one, or ends like it', async () => {
		const [start, whole] = [`kai${String(turn)}`, `kai${String(turn)}.lumen`];
		const [short, long] = [await newPerson('developer'), await newPerson('developer')];
		await db.update(person).set({ username: start }).where(eq(person.id, short.id));
		await db.update(person).set({ username: whole }).where(eq(person.id, long.id));
		await say(other, `@${whole}, or me@${start}?`);
		expect(await news({ ...short, username: start })).toEqual([]);
		expect(await news({ ...long, username: whole })).toEqual([
			{ what: 'named', by: other.username }
		]);
	});

	it('tells nobody who does not manage tasks, nor about a comment that went', async () => {
		const qa = await newPerson('qa');
		await say(other, `@${qa.username} @${dev.username}`);
		expect(await news(qa)).toEqual([]);
		const [said] = (await readTask(db, id, other, next()))?.said ?? [];
		await removeTaskComment(db, { task: id, id: said?.id ?? 0, by: other }, next());
		expect(await news(dev)).toEqual([]);
	});

	it('goes with what was taken back', async () => {
		await give(undefined, dev);
		await say(other);
		const [said] = (await readTask(db, id, other, next()))?.said ?? [];
		await removeTaskComment(db, { task: id, id: said?.id ?? 0, by: other }, next());
		expect(await news(dev)).toEqual([{ what: 'assigned' }]);
		const done = await readDone(db, { task: id }, manager.id, next());
		await undoWork(db, manager, done?.id ?? 0, next());
		expect(await news(dev)).toEqual([]);
		await give(undefined, dev);
		await removeTask(db, manager, id, next());
		expect(await news(dev)).toEqual([]);
	});

	it('is read once its page was, and with everything else', async () => {
		await give(undefined, dev);
		await markTaskRead(db, dev.id, id, next());
		expect((await readTaskNews(db, dev)).map(({ unread }) => unread)).toEqual([false]);
		await say(other);
		// Of what they did not read, not of what was there before.
		expect(await readTaskNews(db, dev)).toMatchObject([
			{ unread: true, news: [{ what: 'commented', count: 1 }] }
		]);
		await markAllRead(db, dev.id, next());
		expect((await readWholeBell(db, dev)).map(({ kind, unread }) => [kind, unread])).toEqual([
			['task', false]
		]);
	});

	it('is for whoever manages tasks', async () => {
		await give(undefined, dev);
		const gone = {
			...dev,
			rights: rightsOf('developer', [{ role: 'developer', right: 'tasks', has: false }])
		};
		expect(await readTaskNews(db, gone)).toEqual([]);
		await db.update(person).set({ role: 'resident' }).where(eq(person.id, dev.id));
		expect(await readTaskNews(db, { ...dev, rights: rightsOf('resident') })).toEqual([]);
	});
});
