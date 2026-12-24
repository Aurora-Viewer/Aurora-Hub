import { eq, like } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { saysEnough } from '../../ai.ts';
import { rightsOf } from '../../roles.ts';
import { readActivity } from '../activity.ts';
import type { Database } from '../db/index.ts';
import { aiMonth, person, post, setting } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { setSetting } from '../settings.ts';
import { findSimilar } from '../similar.ts';
import { SiteAway, type Asked, type WayOut } from '../way-out.ts';
import { connectAi, disconnectAi, hasAi, readAiState, type AiMeans } from './connection.ts';
import { pretendClaude } from './pretend.ts';
import { addSame, askSame, findSame, forgetWritings, knownSame, type Writing } from './same.ts';

let db: Database;
let founder: { id: string; rights: ReturnType<typeof rightsOf> };
let fans: number;
let quiet: number;
let hidden: number;

const asked: Asked[] = [];
let instead: WayOut | undefined;
const means: AiMeans = {
	key: randomBytes(32),
	out: (host, one) => {
		asked.push(one);
		return (instead ?? pretendClaude)(host, one);
	}
};
const KEY = 'sk-ant-made-up-key';

interface Sent {
	model: string;
	fallbacks?: string;
	system: { text: string }[];
	messages: { content: { text: string }[] }[];
}
/** What each model read: the one that picks, then the one that compares. */
const sent = () =>
	asked.map(({ body }) => {
		const { model, fallbacks, system, messages } = JSON.parse(body ?? '') as Sent;
		return { model, fallbacks, known: system[1]?.text ?? '', read: messages[0]!.content[0]!.text };
	});

/** A title of its own each time: what was found is kept. */
let turn = 0;
const noisy = (more: Partial<Writing> = {}): Writing => ({
	kind: 'problem',
	title: `My laptop gets very loud ${String(++turn)}`,
	locale: 'en',
	...more
});
const find = (writing: Writing, by = 'someone') => findSame(db, means, by, writing, 1000);
/** Claude says this, whatever it is asked. */
const say =
	(text: string, stop_reason = 'end_turn'): WayOut =>
	() =>
		Promise.resolve({
			status: 200,
			headers: { 'content-type': 'application/json' },
			text: JSON.stringify({
				type: 'message',
				content: [{ type: 'text', text }],
				stop_reason,
				usage: { input_tokens: 100, output_tokens: 100 }
			})
		});

beforeAll(async () => {
	db = await openForTests();
	const [made] = await db
		.insert(person)
		.values({ username: 'founder.test', role: 'founder' })
		.returning({ id: person.id });
	founder = { id: made!.id, rights: rightsOf('founder') };
	const [kept] = await db
		.insert(post)
		.values({ kind: 'problem', title: 'Not shown to anyone', body: 'x', hidden: 'rejected' })
		.returning({ id: post.id });
	hidden = kept!.id;
	const idOf = async (title: string) => {
		const [one] = await db.select({ id: post.id }).from(post).where(eq(post.title, title));
		return one!.id;
	};
	fans = await idOf('Fans spin up when the viewer is minimised');
	quiet = await idOf('A quiet mode for events');
});

beforeEach(async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	instead = undefined;
	await db.delete(setting);
	await db.delete(aiMonth);
	expect(await connectAi(db, means, founder, KEY)).toBe('connected');
	asked.length = 0;
});
afterEach(() => {
	vi.restoreAllMocks();
});

describe('the key', () => {
	it('is tried, kept locked, and only its end is shown', async () => {
		expect(await readAiState(db, means)).toEqual({ is: 'connected', end: '-key', spent: 0 });
		const rows = await db.select().from(setting);
		expect(JSON.stringify(rows)).not.toContain(KEY);
	});

	it.each([
		['not a key', 'key'],
		['sk-ant-wrong-key-here', 'key']
	])('is refused: %s', async (typed, why) => {
		await db.delete(setting);
		expect(await connectAi(db, means, founder, typed)).toBe(why);
		expect(await hasAi(db)).toBe(false);
	});

	it('is not kept when nobody answers', async () => {
		await db.delete(setting);
		instead = () => Promise.reject(new SiteAway('nobody'));
		expect(await connectAi(db, means, founder, KEY)).toBe('silent');
		expect(await readAiState(db, means)).toEqual({ is: 'none' });
		expect(await readAiState(db, undefined)).toEqual({ is: 'unreachable' });
	});

	it('is forgotten, and both are in the activity log', async () => {
		await disconnectAi(db, founder);
		await disconnectAi(db, founder);
		expect(await find(noisy())).toBeUndefined();
		expect(asked).toEqual([]);
		const { rows } = await readActivity(db, 2);
		expect(rows.map(({ who, deed }) => ({ who, ...deed }))).toEqual([
			{ who: 'founder.test', is: 'ai', connected: false },
			{ who: 'founder.test', is: 'ai', connected: true }
		]);
	});
});

describe('the same thing in other words', () => {
	it('is found, with a reason in the language of whoever writes', async () => {
		const writing = noisy({ title: 'Mon ordinateur souffle très fort', locale: 'fr' });
		expect(knownSame(writing)).toBeUndefined();
		const found = await find(writing);
		expect(found).toEqual([
			{ id: fans, very: true, why: expect.stringContaining('fenêtre est cachée') as string }
		]);
		expect(knownSame(writing)).toBe(found);
	});

	it('is forgotten after an hour, with what they were writing', async () => {
		const writing = noisy();
		const found = await find(writing);
		const now = Date.now();
		forgetWritings(new Date(now + 59 * 60_000));
		expect(knownSame(writing)).toBe(found);
		forgetWritings(new Date(now + 61 * 60_000));
		expect(knownSame(writing)).toBeUndefined();
	});

	it('is asked for once, even by two at the same time', async () => {
		const writing = noisy();
		await Promise.all([find(writing), find(writing)]);
		await find(writing);
		expect(asked).toHaveLength(2);
	});

	it('is not looked for all day long by one person', async () => {
		for (let time = 0; time < 30; time++) await find(noisy(), 'curious');
		expect(await find(noisy(), 'curious')).toBeUndefined();
		expect(asked).toHaveLength(60);
		expect(await find(noisy(), 'another')).toHaveLength(1);
	});

	it('is looked for among what everyone sees, without a name', async () => {
		await find(noisy());
		const sent = asked[0]?.body ?? '';
		expect(sent).toContain('Fans spin up when');
		expect(sent).not.toContain('Not shown to anyone');
		expect(sent).not.toContain('founder.test');
	});

	it('is added to what the words found, the closest first', async () => {
		const byWords = await findSimilar(db, { kind: 'idea', title: 'quiet mode events' });
		expect(byWords.map(({ id }) => id)).toEqual([quiet]);
		const same = [{ id: fans, very: true, why: 'Both are loud.' }];
		const both = await addSame(db, [{ ...byWords[0]!, very: false }], same);
		expect(both.map(({ id, very, why }) => ({ id, very, why }))).toEqual([
			{ id: fans, very: true, why: 'Both are loud.' },
			{ id: quiet, very: false, why: undefined }
		]);
		// "No, mine is different".
		expect(await addSame(db, byWords, same, [fans])).toEqual(byWords);
		expect(await addSame(db, [], [{ id: hidden, very: true, why: 'x' }])).toEqual([]);
	});

	it('gives its reason to one the words found too', async () => {
		const byWords = await findSimilar(db, { kind: 'idea', title: 'quiet mode events' });
		const [one, ...more] = await addSame(db, byWords, [{ id: quiet, very: false, why: 'Shows.' }]);
		expect(one).toMatchObject({ id: quiet, very: byWords[0]?.very, why: 'Shows.' });
		expect(more).toEqual([]);
	});
});

describe('the posts that are compared', () => {
	/** The model that picks says this. */
	const pick = (text: string) => {
		instead = (host, one) =>
			(one.body?.includes('"claude-haiku') ? say(text) : pretendClaude)(host, one);
	};
	const lines = (text: string) => text.match(/^\[\d+,/gm) ?? [];

	it('are picked among all of them by the model that costs little', async () => {
		pick(JSON.stringify({ posts: [quiet, fans, 9999] }));
		expect(await find(noisy())).toHaveLength(1);
		const [first, second, ...more] = sent();
		expect(more).toEqual([]);
		expect(first).toMatchObject({ model: 'claude-haiku-5-5', fallbacks: undefined });
		expect(lines(first!.known).length).toBeGreaterThan(30);
		expect(second).toMatchObject({ model: 'claude-sonnet-5-6', fallbacks: 'default', known: '' });
		expect(lines(second!.read).sort()).toEqual([`[${String(fans)},`, `[${String(quiet)},`].sort());
	});

	it('are also those that share words', async () => {
		pick('{"posts":[]}');
		await find(noisy({ title: 'Quiet mode during events', kind: 'idea' }));
		expect(lines(sent()[1]!.read)).toContain(`[${String(quiet)},`);
	});

	it('are none when nothing is near: the other model is not asked', async () => {
		pick('{"posts":[]}');
		expect(await find(noisy({ title: 'Xylophone zeppelin quartz' }))).toEqual([]);
		expect(asked).toHaveLength(1);
	});

	it('are the newest, those that most want, and those that share words with it', async () => {
		pick('{"posts":[]}');
		const many = Array.from({ length: 900 }, (_, turn) => ({
			kind: 'idea' as const,
			title: `Zebra ${String(turn)}`,
			body: `Zebra ${String(turn)}, and more.`,
			oldVotes: turn < 40 ? 900 - turn : 0,
			titleWords: turn === 50 ? ['xylophon'] : []
		}));
		const added = await db.insert(post).values(many).returning({ id: post.id });
		const own = added.at(-1)!.id;
		try {
			await find(noisy({ title: 'A xylophone' }));
			await find(noisy());
			const [first, second] = sent().filter(({ model }) => model.includes('haiku'));
			const list: string[] = lines(first!.known);
			const has = (turn: number) => list.includes(`[${String(added[turn]!.id)},`);
			expect([0, 39, 899].map(has)).toEqual([true, true, true]);
			expect(has(50)).toBe(false);
			expect(first!.read).toContain('"Zebra 50"');
			expect(list.length).toBeLessThan(850);
			// Always the same words, and none twice.
			expect(second!.known).toBe(first!.known);
			expect(first!.known).toContain(`[${String(own)},"Zebra 899",", and more."]`);

			// A post that is there already is not compared with itself.
			asked.length = 0;
			pick(JSON.stringify({ posts: [own, fans] }));
			await askSame(db, means, { ...noisy(), id: own }, 1000);
			const [again, compared] = sent();
			expect(again!.known).toBe(first!.known);
			expect(lines(compared!.read)).toEqual([`[${String(fans)},`]);
		} finally {
			await db.delete(post).where(like(post.title, 'Zebra %'));
		}
	});

	it.each([
		['makes no sense', '{"other":1}'],
		['is cut', '{"posts":[']
	])('are all of them when the pick %s', async (_, text) => {
		pick(text);
		expect(await find(noisy())).toHaveLength(1);
		const [first, second] = sent();
		expect(lines(second!.read)).toEqual(lines(first!.known));
	});
});

describe('an answer that makes no sense', () => {
	it.each([
		['a post that does not exist', '{"same":[{"post":999,"why":"x","close":"very"}]}', []],
		['a post without a reason', '{"same":[{"post":1,"why":" ","close":"very"}]}', []],
		['something else', '{"other":1}', []]
	])('is left out: %s', async (_, text, found) => {
		instead = say(text);
		expect(await find(noisy())).toEqual(found);
	});

	it.each([
		['cut', '{"same":[', 'max_tokens'],
		['declined', '', 'refusal'],
		['broken', '{"same":[', 'end_turn']
	])('is no answer, but it is counted: %s', async (_, text, stop) => {
		instead = say(text, stop);
		expect(await find(noisy())).toBeUndefined();
		// 100 tokens in, 100 out, from each model.
		expect(await readAiState(db, means)).toMatchObject({ spent: 0.00126 });
	});

	it('is one line, not a whole text', async () => {
		instead = say(
			JSON.stringify({ same: [{ post: fans, why: `a\n${'b'.repeat(500)}`, close: 'x' }] })
		);
		const [one] = (await find(noisy())) ?? [];
		expect(one?.why).toHaveLength(200);
		expect(one).toMatchObject({ very: false, why: expect.stringMatching(/^a b.*…$/) as string });
	});
});

describe('the money', () => {
	it('is counted, and stops at the limit of the month', async () => {
		await find(noisy());
		const { spent } = (await readAiState(db, means)) as { spent: number };
		expect(spent).toBeGreaterThan(0.0015);
		expect(spent).toBeLessThan(0.01);

		await setSetting(db, founder, 'ai-dollars', 5);
		await db.update(aiMonth).set({ spent: 5_000_000 });
		asked.length = 0;
		expect(await find(noisy())).toBeUndefined();
		expect(asked).toEqual([]);
		expect(await readAiState(db, means)).toMatchObject({ spent: 5, trouble: 'spent' });
		// Next month.
		const next = new Date(Date.now() + 32 * 24 * 60 * 60 * 1000);
		expect(await readAiState(db, means, next)).toMatchObject({ spent: 0 });
	});

	it('can be all gone: the hub says it, and does not insist', async () => {
		await db.delete(setting);
		await connectAi(db, means, founder, 'sk-ant-empty-account');
		asked.length = 0;
		expect(await find(noisy())).toBeUndefined();
		expect(await find(noisy())).toBeUndefined();
		expect(asked).toHaveLength(1);
		expect(await readAiState(db, means)).toMatchObject({ trouble: 'credit' });
	});

	it('is not spent twice when nobody answers, and the next one asks again', async () => {
		instead = () => Promise.reject(new SiteAway('nobody'));
		const writing = noisy();
		expect(await find(writing)).toBeUndefined();
		expect(await readAiState(db, means)).toMatchObject({ spent: 0, trouble: 'silent' });
		instead = undefined;
		expect(await find(writing)).toHaveLength(1);
		expect(await readAiState(db, means)).not.toHaveProperty('trouble');
	});
});

it('looks once a title says enough', () => {
	expect(['Lag', 'It is slow', 'It is slow in shops'].map(saysEnough)).toEqual([
		false,
		false,
		true
	]);
	expect(['日本語', '日本語入力がおかしい'].map(saysEnough)).toEqual([false, true]);
});
