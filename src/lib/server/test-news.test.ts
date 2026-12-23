import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { rightsOf, type Role } from '../roles.ts';
import type { TestStep, Verdict } from '../tests.ts';
import { markAllRead, readWholeBell } from './bell.ts';
import type { Database } from './db/index.ts';
import { person, test } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { markTestRead, readTestNews } from './test-news.ts';
import { addTest, answerTest, closeTest, editTest, readTestDraft, removeTest } from './tests.ts';

let db: Database;
let turn = 0;
let clock = 0;
/** Each thing happens a moment after the one before, and after the people came. */
const next = () => new Date((clock = Math.max(clock, Date.now()) + 1000));

async function newPerson(role: Role) {
	const avatarKey = `b8000000-0000-4000-8000-${String(++turn).padStart(12, '0')}`;
	const username = `${role}${String(turn)}.test`;
	const [one] = await db
		.insert(person)
		.values({ username, role, avatarKey })
		.returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}
type Someone = Awaited<ReturnType<typeof newPerson>>;

let manager: Someone;
let tester: Someone;
let qa: Someone;
let id: number;
let text: Parameters<typeof addTest>[2];

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(test);
	manager = await newPerson('manager');
	tester = await newPerson('tester');
	qa = await newPerson('qa');
	text = {
		title: 'Try the doors',
		steps: [{ text: 'Open one.', expect: '' }],
		build: null,
		link: null,
		due: null,
		postId: null,
		groups: ['qa'],
		people: [tester.id]
	};
	id = await addTest(db, manager, text, undefined, next());
});

const edit = async (steps: TestStep[], people = [tester.id]) => {
	const start = await readTestDraft(db, id, manager);
	return editTest(db, id, { ...text, people, steps }, start?.version ?? '', next());
};
const answer = async (who: Someone, verdict: Verdict) => {
	const [found] = await db.select().from(test);
	const version = found?.stepsAt.toISOString() ?? '';
	const pictures = { added: [], kept: [] };
	return answerTest(db, who, id, { verdict, body: '', pictures, version }, next());
};
const news = async (who: Someone) =>
	(await readTestNews(db, who)).map(({ what, by }) => (by ? `${what} ${by}` : what));

describe('the news of a test', () => {
	it('tells those it asks, by name or with their group, and not whoever wrote it', async () => {
		expect(await readTestNews(db, tester)).toMatchObject([
			{ kind: 'test', id, title: 'Try the doors', what: 'asked', unread: true }
		]);
		expect(await news(qa)).toEqual(['asked']);
		expect(await news(manager)).toEqual([]);
		expect(await news(await newPerson('tester'))).toEqual([]);
	});

	it('says nothing of what a group was asked before someone came', async () => {
		const late = await newPerson('qa');
		await db
			.update(person)
			.set({ createdAt: new Date(clock + 1) })
			.where(eq(person.id, late.id));
		expect(await news(late)).toEqual([]);
		await edit([{ text: 'Open two.', expect: '' }]);
		expect(await news(late)).toEqual([]);
		await addTest(db, manager, { ...text, title: 'Try the windows' }, undefined, next());
		expect(await news(late)).toEqual(['asked']);
	});

	it('asks again when the steps changed, while it still asks them', async () => {
		await answer(tester, 'passed');
		await edit([{ text: 'Knock.', expect: '' }]);
		expect(await news(tester)).toEqual(['again']);
		await edit([{ text: 'Knock.', expect: '' }], []);
		expect(await news(tester)).toEqual([]);
	});

	it('goes when the test is closed or removed', async () => {
		await closeTest(db, manager, id, true, next());
		expect(await news(tester)).toEqual([]);
		await closeTest(db, manager, id, false, next());
		expect(await news(tester)).toEqual(['asked']);
		await answer(tester, 'failed');
		await removeTest(db, manager, id, next());
		expect([await news(tester), await news(manager)]).toEqual([[], []]);
	});

	it('tells whoever wrote it that someone failed, or that all is good', async () => {
		await answer(tester, 'passed');
		expect(await news(manager)).toEqual([]);
		await answer(qa, 'failed');
		expect(await news(manager)).toEqual([`failed ${qa.username}`]);
		await answer(qa, 'passed');
		expect(await news(manager)).toEqual([`passed ${qa.username}`]);
		// Only while they still see the tests.
		expect(await news({ ...manager, role: 'resident', rights: [] })).toEqual([]);
	});

	it('is read once its page was, and with everything else', async () => {
		await markTestRead(db, tester.id, id, next());
		expect((await readTestNews(db, tester)).map(({ unread }) => unread)).toEqual([false]);
		await answer(tester, 'failed');
		expect((await readTestNews(db, manager)).map(({ unread }) => unread)).toEqual([true]);
		await markAllRead(db, manager.id, next());
		expect((await readWholeBell(db, manager)).map(({ kind, unread }) => [kind, unread])).toEqual([
			['test', false]
		]);
	});
});
