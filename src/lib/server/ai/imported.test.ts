import { eq, isNotNull } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Status } from '../../board.ts';
import type { Database } from '../db/index.ts';
import { aiLook, aiMonth, lookAlike, person, picture, post, setting } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { setSetting } from '../settings.ts';
import { SiteAway, type Answered, type Asked, type WayOut } from '../way-out.ts';
import { tokensOf } from './claude.ts';
import { connectAi, type AiMeans } from './connection.ts';
import {
	compareImported,
	looksEnglish,
	readImported,
	startImported,
	stopImported
} from './imported.ts';
import { lookAtNext } from './look.ts';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const now = new Date('2026-06-15T12:00:00Z');
const later = (more: number) => new Date(now.getTime() + more);

let db: Database;
let founder: { id: string };

interface Question {
	is: 'pick' | 'compare' | 'look';
	/** The title of the post it is about. */
	about: string;
	/** The numbers of the posts in its list. */
	list: number[];
	known: string;
	task: string;
}
const asked: Question[] = [];
/** How many were under way at the same time, at most. */
let together = 0;
let open = 0;
/** How long Claude thinks. Longer to see who asks together: a real PostgreSQL lets them come one by one. */
let thinks = 1;
/** What each post says the same as, by title: both models agree. */
let same: Record<string, number[]> = {};
let close = 'very';
let instead: ((question: Question) => Answered | Promise<Answered> | undefined) | undefined;

const answer = (body: object, status = 200, headers = {}): Answered => ({
	status,
	headers: { 'content-type': 'application/json', ...headers },
	text: JSON.stringify(body)
});
const say = (said: object, stop_reason = 'end_turn') =>
	answer({
		type: 'message',
		content: [{ type: 'text', text: JSON.stringify(said) }],
		stop_reason,
		usage: { input_tokens: 1000, output_tokens: 100 }
	});

function readQuestion({ body }: Asked): Question {
	const { model, system, messages } = JSON.parse(body ?? '') as {
		model: string;
		system: { text: string }[];
		messages: { content: { text: string }[] }[];
	};
	const text = messages[0]!.content.at(-1)!.text;
	const known = system[1]?.text ?? '';
	const numbers = (list: string) => [...list.matchAll(/^\[(\d+),/gm)].map(([, id]) => Number(id));
	const task = system[0]!.text;
	if (text.startsWith('The post:')) {
		const { title } = JSON.parse(text.slice('The post:\n'.length)) as { title: string };
		return { is: 'look', about: title, list: [], known, task };
	}
	const [, one] = /^(?:One of them|The new post):\n(.*)$/m.exec(text) ?? [];
	const about = (JSON.parse(one ?? '') as string[])[1]!;
	return model.includes('haiku')
		? { is: 'pick', about, list: numbers(known), known, task }
		: { is: 'compare', about, list: numbers(text.split('The new post:')[0]!), known, task };
}

const claude: WayOut = async (_, one) => {
	if (one.path.startsWith('/v1/models/')) return answer({ type: 'model' });
	const question = readQuestion(one);
	asked.push(question);
	together = Math.max(together, ++open);
	await new Promise((resolve) => setTimeout(resolve, thinks));
	open--;
	const other = await instead?.(question);
	if (other) return other;
	const found = same[question.about] ?? [];
	if (question.is === 'pick') return say({ posts: found });
	if (question.is === 'look') {
		return say({ adult: [1], english: { title: 'Hats', body: 'It flies.', steps: '', why: '' } });
	}
	const both = question.list.filter((id) => found.includes(id));
	return say({ same: both.map((id) => ({ post: id, why: 'Both want it.', close })) });
};
const means: AiMeans = { key: randomBytes(32), out: claude };

interface Written {
	source?: 'fider' | 'github' | null;
	status?: Status;
	body?: string;
	hidden?: 'rejected';
}
async function write(title: string, { source = 'fider', body, ...more }: Written = {}) {
	const says = body ?? 'I would like to have this in the viewer.';
	const [added] = await db
		.insert(post)
		.values({ kind: 'idea', title, body: says, source, createdAt: later(-90 * DAY), ...more })
		.returning({ id: post.id });
	return added!.id;
}
const next = (at = now) => compareImported(db, means, at);
/** Goes on until nothing is left to ask. */
async function all(at = now) {
	asked.length = 0;
	while (await next(at));
	return asked;
}
const about = (is: Question['is']) => asked.filter((one) => one.is === is).map((one) => one.about);
const pairs = async () =>
	(await db.select().from(lookAlike)).map(({ postId, otherId }) => [postId, otherId]);
const state = () => readImported(db);

beforeAll(async () => {
	db = await openForTests();
	const [made] = await db
		.insert(person)
		.values({ username: 'founder.test', role: 'founder' })
		.returning({ id: person.id });
	founder = { id: made!.id };
}, 60_000);

beforeEach(async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	await db.delete(post);
	await db.delete(setting);
	await db.delete(aiMonth);
	// The list of the test before is forgotten.
	await next();
	expect(await connectAi(db, means, founder, 'sk-ant-made-up-key', now)).toBe('connected');
	[instead, same, close] = [undefined, {}, 'very'];
	[together, open, thinks] = [0, 0, 1];
	asked.length = 0;
});
afterEach(() => {
	vi.restoreAllMocks();
});

describe('a founder', () => {
	it('starts it: before that, nothing is asked', async () => {
		await write('Dark theme');
		await write('Night colours');
		expect(await all()).toEqual([]);
		expect(await lookAtNext(db, means, now)).toBe(false);
		expect(await state()).toMatchObject({ done: 0, left: 2, pairs: 0, cost: 1, goesOn: false });
		await startImported(db);
		expect(await state()).toMatchObject({ left: 2, goesOn: true });
		await all();
		expect(about('pick')).toEqual(['Dark theme', 'Night colours']);
		// It is over by itself.
		expect(await state()).toMatchObject({ done: 2, left: 0, goesOn: false });
	});

	it('stops it, and goes on later with those that are left', async () => {
		await write('First');
		await write('Second');
		await startImported(db);
		await next();
		await stopImported(db);
		expect(await all()).toEqual([]);
		expect(await state()).toMatchObject({ done: 1, left: 1, goesOn: false });
		await startImported(db);
		await all();
		expect(about('pick')).toEqual(['Second']);
	});

	it('hears nothing about it when nothing was imported', async () => {
		await write('Written here', { source: null });
		await write('Done there', { status: 'released' });
		expect(await state()).toBeUndefined();
	});
});

describe('what is compared', () => {
	it('is each open one that everyone sees, with every post, those that are done too', async () => {
		const open = await write('Dark theme');
		const here = await write('Written here', { source: null });
		const done = await write('Night colours', { status: 'released' });
		const refused = await write('See through walls', { status: 'declined' });
		const hidden = await write('Hidden', { hidden: 'rejected' });
		same = { 'Dark theme': [done, hidden, 9999] };
		await startImported(db);
		await all();
		expect(about('pick')).toEqual(['Dark theme']);
		expect(asked[0]!.list).toEqual([open, here, done, refused]);
		// Only with what was picked, and only what can be: never with itself.
		expect(asked[1]).toMatchObject({ is: 'compare', list: [done] });
		expect(await pairs()).toEqual([[open, done]]);
	});

	it('asks the other model nothing when nothing was picked', async () => {
		await write('Dark theme');
		await startImported(db);
		await all();
		expect(asked.map(({ is }) => is)).toEqual(['pick']);
	});

	it('is each pair once, whichever of the two is first', async () => {
		const [one, two, three] = [await write('One'), await write('Two'), await write('Three')];
		for (const title of ['Four', 'Five', 'Six']) await write(title);
		// "Two" and "Three" have their turn together, "One" before them and "Six" after.
		same = { One: [two], Two: [one, three], Three: [two], Six: [one, three] };
		await startImported(db);
		await all();
		const compared = asked.filter(({ is }) => is === 'compare');
		expect(compared.map((one) => [one.about, one.list])).toEqual([
			['One', [two]],
			['Two', [three]],
			['Six', [one, three]]
		]);
		expect(await pairs()).toHaveLength(4);
	});

	it('only gives the queue those that are very similar', async () => {
		same = { Two: [await write('One')] };
		await write('Two');
		close = 'maybe';
		await startImported(db);
		await all();
		expect(about('compare')).toEqual(['Two']);
		expect(await pairs()).toEqual([]);
	});

	it('is also a post that is imported later, once a founder says so', async () => {
		const old = await write('One');
		await startImported(db);
		await all();
		const fresh = await write('Two');
		same = { One: [fresh], Two: [old] };
		expect(await all()).toEqual([]);
		expect(await state()).toMatchObject({ done: 1, left: 1, goesOn: false });
		await startImported(db);
		await all();
		expect(about('pick')).toEqual(['Two']);
		expect(await pairs()).toEqual([[fresh, old]]);
	});

	it('is read again when one comes while it goes on', async () => {
		await write('One');
		await startImported(db);
		await next();
		const fresh = await write('Two');
		await all();
		expect(asked[0]).toMatchObject({ about: 'Two' });
		expect(asked[0]!.list).toContain(fresh);
	});
});

describe('the list', () => {
	it('is the same at each question, and the first one goes alone', async () => {
		thinks = 200;
		for (let turn = 1; turn <= 6; turn++) await write(`Post ${String(turn)}`);
		await startImported(db);
		await next();
		expect([asked.length, together]).toEqual([1, 1]);
		// Someone of the team works meanwhile.
		await db.update(post).set({ hidden: 'merged' }).where(eq(post.title, 'Post 2'));
		await next();
		expect([asked.length, together]).toEqual([5, 4]);
		expect(new Set(asked.map(({ known }) => known)).size).toBe(1);
		// After a while, Claude does not have it ready any more.
		together = 0;
		await write('Post 7');
		await write('Post 8');
		await next(later(10 * MINUTE));
		expect([asked.length, together]).toEqual([6, 1]);
	});

	it('is cut in two when one question would be too long', async () => {
		const title = (turn: number) => `${String(turn)} ${'a long title '.repeat(9)}`;
		const many = Array.from({ length: 2400 }, (_, turn) => ({
			kind: 'idea' as const,
			title: title(turn),
			body: 'x',
			source: null
		}));
		for (let at = 0; at < many.length; at += 600) {
			await db.insert(post).values(many.slice(at, at + 600));
		}
		const [first] = await db
			.select({ id: post.id })
			.from(post)
			.where(eq(post.title, title(0)));
		const last = await write('The last one');
		same = { 'The last one': [first!.id] };
		await startImported(db);
		await all();
		const lists = asked.filter(({ is }) => is === 'pick');
		expect(lists).toHaveLength(2);
		for (const { known, task } of lists) expect(tokensOf(known + task)).toBeLessThan(85_000);
		expect(lists.flatMap(({ list }) => list)).toHaveLength(2401);
		expect(await pairs()).toEqual([[last, first!.id]]);
	}, 30_000);
});

describe('the look', () => {
	it('is for what may be another language or a picture for adults, never for spam', async () => {
		const plain = await write('Dark theme');
		const hat = await write('Chapeau', { body: 'Il vole tout seul quand je saute.' });
		const drawn = await write('A picture of it');
		const marked = await write('Another picture');
		const file = new Uint8Array([1]);
		const draw = { place: 0, width: 1, height: 1, large: file, small: file, blurred: file };
		await db.insert(picture).values([
			{ ...draw, postId: drawn },
			{ ...draw, postId: marked, adult: true }
		]);
		await startImported(db);
		await all();
		// Asked together: any of the two can be first.
		expect(about('look').sort()).toEqual(['A picture of it', 'Chapeau']);
		expect(asked.find(({ is }) => is === 'look')?.task).not.toContain('spam');
		const looks = await db.select().from(aiLook);
		expect(looks.every(({ lookedAt, spam }) => lookedAt && spam === null)).toBe(true);
		expect(looks.find(({ postId }) => postId === hat)).toMatchObject({ title: 'Hats' });
		expect(looks.find(({ postId }) => postId === plain)).toMatchObject({ title: null });
		const adult = await db.select().from(picture).where(eq(picture.looksAdult, true));
		expect(adult.map(({ postId }) => postId)).toEqual([drawn]);
	});

	it.each([
		['Add a dark theme to the viewer', true],
		['Radar\nIt would be nice if the list could show who is near me', true],
		['Fenêtre des groupes\nElle se ferme toute seule quand je change de région', false],
		['Inventar\nMeine Idee wäre, dass ich leere Ordner auf einmal löschen kann', false],
		['Ventana de chat\nNo se puede mover cuando hay mucha gente en la región', false],
		['Janela de chat\nEla fecha sozinha quando eu mudo de região', false],
		['Venster\nHet sluit vanzelf als ik naar een andere plek ga', false],
		['ミニマップの表示がおかしい', false],
		['Добавьте русский язык', false],
		['Kettle', false]
	])('knows that this is in English or not: %s', (text, english) => {
		expect(looksEnglish(text)).toBe(english);
	});
});

describe('the money', () => {
	const spent = async () => (await db.select().from(aiMonth))[0];

	it('is counted when several questions run at once', async () => {
		thinks = 200;
		for (let turn = 1; turn <= 5; turn++) await write(`Post ${String(turn)}`);
		await startImported(db);
		await all();
		expect(together).toBe(4);
		// 1,000 tokens in and 100 out, five times.
		expect(await spent()).toMatchObject({ spent: 5 * 150, asked: 5 });
	});

	it('does not go past the limit because several run at once', async () => {
		thinks = 200;
		for (let turn = 1; turn <= 5; turn++) await write(`Post ${String(turn)}`);
		await startImported(db);
		await next();
		// Enough for one question, not for four.
		await db.update(aiMonth).set({ spent: 20_000_000 - 1000 });
		[asked.length, together] = [0, 0];
		await next();
		// One at a time. Another can go once the first is over: what it did not cost is there again.
		expect(together).toBe(1);
		expect((await spent())?.spent).toBeLessThan(20_000_000);
		// The others did not have their turn: it is still theirs. Any of the four can come first.
		const tries = await db.select({ tries: aiLook.tries }).from(aiLook);
		expect(tries.filter((one) => one.tries > 0)).toHaveLength(1 + asked.length);
	});

	it.each([
		['the next month', () => Promise.resolve(later(20 * DAY))],
		[
			'once a founder raises the limit',
			async () => {
				await setSetting(db, founder, 'ai-dollars', 50);
				return now;
			}
		]
	])('waits at the limit of the month, and goes on %s', async (_, goOn) => {
		await write('One');
		await startImported(db);
		await db.insert(aiMonth).values({ month: '2026-06', spent: 20_000_000, asked: 1 });
		expect(await all()).toEqual([]);
		expect(await state()).toMatchObject({ left: 1, goesOn: true });
		expect(await all(await goOn())).toHaveLength(1);
		expect(await state()).toMatchObject({ done: 1, left: 0 });
	});

	it('is asked for once: after a restart, it goes on with those that are left', async () => {
		for (const title of ['One', 'Two', 'Three']) await write(title);
		await startImported(db);
		await next();
		vi.resetModules();
		const again = await import('./imported.ts');
		asked.length = 0;
		while (await again.compareImported(db, means, now));
		expect(about('pick')).toEqual(['Two', 'Three']);
		expect(await state()).toMatchObject({ done: 3, left: 0, goesOn: false });
	});
});

describe('an answer that does not come', () => {
	const busy = (wait: object = { 'retry-after-ms': '1' }) =>
		answer({ type: 'error', error: { type: 'rate_limit_error', message: 'x' } }, 429, wait);

	it('is asked for again after a while when Claude is busy', async () => {
		await write('One');
		await startImported(db);
		let times = 0;
		instead = () => (++times <= 2 ? busy() : undefined);
		await all();
		expect(about('pick')).toEqual(['One', 'One', 'One']);
		expect((await db.select().from(aiLook))[0]).toMatchObject({ tries: 1, comparedAt: now });
	});

	it('is left for later when Claude wants to be left alone for long', async () => {
		await write('One');
		await startImported(db);
		instead = () => busy({ 'retry-after': '3600' });
		expect(await next()).toBe(false);
		expect(about('pick')).toEqual(['One']);
		expect((await db.select().from(aiLook))[0]).toMatchObject({ tries: 0, comparedAt: null });
	});

	it('is no try when nobody is there: the hub waits, then goes on', async () => {
		await write('One');
		await startImported(db);
		instead = () => Promise.reject(new SiteAway('nobody'));
		vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void) => {
			queueMicrotask(run);
			return 0;
		}) as never);
		expect(await next()).toBe(false);
		vi.mocked(setTimeout).mockRestore();
		instead = undefined;
		asked.length = 0;
		expect(await next(later(MINUTE))).toBe(false);
		expect(asked).toEqual([]);
		expect((await db.select().from(aiLook))[0]).toMatchObject({ tries: 0 });
		await all(later(6 * MINUTE));
		expect(about('pick')).toEqual(['One']);
	});

	it('is asked for three times when it makes no sense, after the others', async () => {
		await write('One');
		await write('Two');
		await startImported(db);
		instead = (one) => (one.about === 'One' ? say({ other: 1 }) : undefined);
		await all();
		expect(about('pick')).toEqual(['One', 'Two', 'One', 'One']);
		expect(await state()).toMatchObject({ done: 1, left: 1, goesOn: false });
		instead = undefined;
		await startImported(db);
		await all();
		expect(about('pick')).toEqual(['One']);
		expect(await state()).toMatchObject({ done: 2, left: 0 });
	});
});

it('counts the pairs it proposed, not those that share words', async () => {
	const [one, two] = [await write('One'), await write('Two')];
	const here = await write('Written here', { source: null });
	await db.insert(lookAlike).values({ postId: here, otherId: one, place: 0, shared: ['one'] });
	same = { Two: [one] };
	await startImported(db);
	await all();
	expect(await state()).toMatchObject({ pairs: 1 });
	expect(await db.$count(lookAlike, isNotNull(lookAlike.why))).toBe(1);
	expect(await pairs()).toContainEqual([two, one]);
});
