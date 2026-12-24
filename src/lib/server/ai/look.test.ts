import { eq } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hidden } from '../../board.ts';
import { UNDO_LASTS } from '../../progress.ts';
import { rightsOf, type Role } from '../../roles.ts';
import { readActivity } from '../activity.ts';
import { readBoard, readPost } from '../board.ts';
import type { Database } from '../db/index.ts';
import {
	aiLook,
	aiMonth,
	crash,
	epic,
	lookAlike,
	person,
	picture,
	post,
	setting,
	task,
	test
} from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { setPostHidden } from '../hiding.ts';
import {
	decideHeld,
	decidePicture,
	hideSpam,
	keepApart,
	mergePosts,
	notSpam,
	readQueue,
	undoDecision
} from '../moderation.ts';
import { addPost, correctPost } from '../posting.ts';
import { SiteAway, type Asked, type WayOut } from '../way-out.ts';
import { connectAi, disconnectAi, readAiState, type AiMeans } from './connection.ts';
import { readInEnglish } from './english.ts';
import { lookAtNext, readLook } from './look.ts';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = new Date('2026-06-15T12:00:00Z');
const later = (more: number) => new Date(now.getTime() + more);

let db: Database;
const people = {} as Record<
	'founder' | 'moderator' | 'community' | 'qa' | 'resident',
	{ id: string; role: Role; rights: ReturnType<typeof rightsOf> }
>;

/** What the AI is asked, and what it says: about how a post looks, then about which are the same. */
const asked: string[] = [];
const sent: { source: { media_type: string; data: string } }[][] = [];
let look: unknown;
let same: unknown;
let stop = 'end_turn';
let instead: WayOut | undefined;
const nothing = { spam: '', adult: [], english: { title: '', body: '', steps: '', why: '' } };

const answer = (body: object) => ({
	status: 200,
	headers: { 'content-type': 'application/json' },
	text: JSON.stringify(body)
});
const claude: WayOut = (host, one: Asked) => {
	if (one.path.startsWith('/v1/models/')) return Promise.resolve(answer({ type: 'model' }));
	const { messages } = JSON.parse(one.body ?? '') as {
		messages: { content: { type: string; text: string }[] }[];
	};
	const content = messages[0]!.content;
	const text = content.at(-1)!.text;
	asked.push(text);
	sent.push(content.filter(({ type }) => type === 'image') as never);
	if (instead) return instead(host, one);
	const said = text.startsWith('The post:') ? look : same;
	return Promise.resolve(
		answer({
			type: 'message',
			content: [{ type: 'text', text: typeof said === 'string' ? said : JSON.stringify(said) }],
			stop_reason: stop,
			usage: { input_tokens: 100, output_tokens: 100 }
		})
	);
};
const means: AiMeans = { key: randomBytes(32), out: claude };

const file = (first: number) => new Uint8Array([first, 2, 3]);
const drawn = (first: number, adult = false) => ({
	adult,
	width: 2,
	height: 1,
	large: file(9),
	small: file(first),
	blurred: file(9)
});

interface Written {
	title?: string;
	body?: string;
	steps?: string;
	by?: { id: string };
	at?: Date;
	hidden?: Hidden | null;
	pictures?: ReturnType<typeof drawn>[];
}
let turn = 0;
/** A title that looks like no other one. */
const WORDS = [
	'Anvil',
	'Bison',
	'Cedar',
	'Dune',
	'Ember',
	'Fjord',
	'Gull',
	'Heron',
	'Iris',
	'Jade'
];
async function write({
	title = `${WORDS[turn++ % WORDS.length]!}${String(turn)}`,
	body = 'x',
	steps = '',
	by = people.resident,
	at = now,
	hidden = null,
	pictures = []
}: Written = {}) {
	const details = { kind: 'problem' as const, title, body, steps, viewer: 'Aurora 1.2', why: '' };
	const id = await addPost(db, by.id, details, pictures);
	await db.update(post).set({ createdAt: at, hidden }).where(eq(post.id, id));
	return id;
}

/** Its author changes it. */
const correct = (id: number, title: string, at = now) => {
	const details = { title, body: 'x', steps: '', viewer: 'Aurora 1.2', why: '' };
	const pictures = { added: [], kept: [] };
	return correctPost(db, 'problems', id, people.resident.id, details, pictures, at);
};

const next = (at = now) => lookAtNext(db, means, at);
/** Looks until nothing is left. Gives the titles it asked about, each question once. */
async function all(at = now) {
	asked.length = 0;
	while (await next(at));
	return asked
		.filter((one) => one.startsWith('The post:'))
		.map((one) => (JSON.parse(one.slice('The post:\n'.length)) as { title: string }).title);
}
const kept = async (id: number) => (await db.select().from(aiLook).where(eq(aiLook.postId, id)))[0];
const queue = async (who: keyof typeof people = 'moderator') => {
	const { now: here, count } = await readQueue(db, people[who], [], now);
	return here && { id: here.id, is: here.item.is, count };
};

beforeAll(async () => {
	db = await openForTests();
	for (const role of ['founder', 'moderator', 'community', 'qa', 'resident'] as const) {
		const [made] = await db
			.insert(person)
			.values({ username: `${role}.test`, role })
			.returning({ id: person.id });
		people[role] = { id: made!.id, role, rights: rightsOf(role) };
	}
}, 60_000);

beforeEach(async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	await db.delete(post);
	await db.delete(task);
	await db.delete(epic);
	await db.delete(crash);
	await db.delete(test);
	await db.delete(setting);
	await db.delete(aiMonth);
	instead = undefined;
	stop = 'end_turn';
	look = nothing;
	same = { same: [] };
	expect(await connectAi(db, means, people.founder, 'sk-ant-made-up-key', now)).toBe('connected');
	asked.length = 0;
	sent.length = 0;
});
afterEach(() => {
	vi.restoreAllMocks();
});

describe('what is looked at', () => {
	it('is each new post, once, the oldest first', async () => {
		await write({ title: 'First' });
		await write({ title: 'Second' });
		expect(await all()).toEqual(['First', 'Second']);
		expect(await all(later(DAY))).toEqual([]);
		await write({ title: 'Third' });
		expect(await all()).toEqual(['Third']);
	});

	it('is never a post that waits, is hidden or was merged, nor one older than a week', async () => {
		for (const hidden of ['held', 'rejected'] as const) await write({ title: hidden, hidden });
		await write({ title: 'Old', at: later(-7 * DAY - 1) });
		await write({ title: 'Nearly old', at: later(-7 * DAY + HOUR) });
		expect(await all()).toEqual(['Nearly old']);
		expect(asked.join()).not.toMatch(/held|rejected/);
	});

	it('is one that waited, once it is published, however long that took', async () => {
		const id = await write({ title: 'Waited', at: later(-20 * DAY), hidden: 'held' });
		expect(await all()).toEqual([]);
		await decideHeld(db, people.moderator, id, 'publish', now);
		expect(await all()).toEqual(['Waited']);
	});

	it('is one again when its author changes what it says, however old it is', async () => {
		const id = await write({ title: 'Teh kettle', at: later(-30 * DAY) });
		expect(await all()).toEqual([]);
		await correct(id, 'The kettle');
		expect(await all()).toEqual(['The kettle']);
		expect(await all()).toEqual([]);
	});

	it('is never one of the import, however new', async () => {
		const id = await write({ title: 'From before' });
		await db.update(post).set({ source: 'fider', sourceNumber: 12 }).where(eq(post.id, id));
		await write({ title: 'From here' });
		expect(await all()).toEqual(['From here']);
	});

	it('is nothing without the AI, nor over the limit of the month', async () => {
		await write();
		expect(await lookAtNext(db, undefined, now)).toBe(false);
		await db.insert(aiMonth).values({ month: '2026-06', spent: 20_000_000, asked: 1 });
		expect(await next()).toBe(false);
		await db.delete(aiMonth);
		await disconnectAi(db, people.founder, now);
		expect(await next()).toBe(false);
		expect(asked).toEqual([]);
		expect(await db.$count(aiLook)).toBe(0);
	});
});

describe('what is sent', () => {
	it('is what the post says, and its small pictures but those marked for adults', async () => {
		await write({
			title: 'Doors',
			body: 'They **squeak**.',
			steps: 'Open one.',
			pictures: [drawn(1), drawn(2, true), drawn(3)]
		});
		await next();
		expect(asked[0]).toBe(
			'The post:\n{"kind":"problem","title":"Doors","body":"They **squeak**.","steps":"Open one."}'
		);
		expect(asked.join()).not.toMatch(/resident|Aurora 1\.2/);
		expect(sent[0]?.map(({ source }) => [source.media_type, source.data])).toEqual(
			[1, 3].map((first) => ['image/webp', Buffer.from(file(first)).toString('base64')])
		);
	});
});

describe('an answer that did not come', () => {
	it('is asked for again after an hour, then a day, then no more', async () => {
		await write({ title: 'Doors' });
		instead = () => Promise.reject(new SiteAway('nobody'));
		expect(await all()).toHaveLength(1);
		expect(await all(later(HOUR - 1))).toEqual([]);
		expect(await all(later(HOUR + 1))).toHaveLength(1);
		expect(await all(later(DAY))).toEqual([]);
		expect(await all(later(DAY + 2 * HOUR))).toHaveLength(1);
		instead = undefined;
		expect(await all(later(3 * DAY))).toEqual([]);
	});

	it.each([
		['declined', nothing, 'refusal'],
		['unreadable', 'no fields', 'end_turn'],
		['of the wrong shape', [], 'end_turn']
	])('is one that is %s: it is paid for all the same', async (_, said, reason) => {
		const id = await write();
		await write({ title: 'Something else', at: later(-20 * DAY) });
		[look, same, stop] = [said, said, reason];
		await all();
		expect(await kept(id)).toMatchObject({ tries: 1, lookedAt: null });
		const { spent } = (await readAiState(db, means, now)) as { spent: number };
		// Both questions, at 0.0012 dollars each.
		expect(spent).toBeCloseTo(0.0024);
	});

	it('does not count when Claude refuses the key: nothing was looked at', async () => {
		const id = await write({ title: 'Doors' });
		instead = () =>
			Promise.resolve({
				...answer({ type: 'error', error: { type: 'authentication_error', message: 'no' } }),
				status: 401
			});
		expect(await all()).toHaveLength(1);
		expect((await kept(id))?.tries).toBe(0);
		// It rests for a while, then asks again.
		instead = undefined;
		expect(await all(later(1000))).toEqual([]);
		expect(await all(later(HOUR))).toEqual(['Doors']);
	});

	it('only asks for what is missing', async () => {
		const id = await write({ title: 'Doors' });
		await write({ title: 'Something else', at: later(-20 * DAY) });
		same = 'nothing to read';
		await all();
		expect(await kept(id)).toMatchObject({ lookedAt: now, comparedAt: null });
		same = { same: [] };
		expect(await all(later(2 * HOUR))).toEqual([]);
		expect(asked).toHaveLength(1);
		expect(await kept(id)).toMatchObject({ lookedAt: now, comparedAt: later(2 * HOUR) });
	});
});

describe('what the AI says', () => {
	const from = { title: 'Chapeau', body: 'Il **vole**.', steps: null, why: null };

	it('is only taken where it makes sense', () => {
		expect(
			readLook({ ...nothing, spam: ' It\nsells hats. ', adult: [2, 2, 9, '1'] }, from, 2)
		).toEqual({ spam: 'It sells hats.', adult: [2], english: null });
		for (const answer of [undefined, null, 'x', 3, []]) {
			expect(readLook(answer, from, 1)).toBeUndefined();
		}
		expect(readLook({ spam: 3, adult: 'all', english: ['x'] }, from, 1)).toEqual({
			spam: null,
			adult: [],
			english: null
		});
	});

	it('is cut when it is too long', () => {
		const long = 'a'.repeat(50_000);
		const said = readLook({ spam: long, english: { title: long, body: long } }, from, 0);
		expect(said?.spam).toHaveLength(200);
		expect(said?.english?.title).toHaveLength(240);
		expect(said?.english?.body).toHaveLength(20_000);
	});

	it('is no translation without a title and a text, nor of what the post does not have', () => {
		const english = (given: object) => readLook({ ...nothing, english: given }, from, 0)?.english;
		expect(english({ title: 'Hat', body: 'It **flies**.', steps: 'Made up', why: 3 })).toEqual({
			title: 'Hat',
			body: 'It **flies**.',
			steps: null,
			why: null
		});
		expect(english({ title: 'Hat', body: ' ' })).toBeNull();
		expect(english({ title: 'Chapeau', body: 'Il **vole**.' })).toBeNull();
	});
});

describe('the same thing in other words', () => {
	const close = (id: number, how = 'very') => ({
		same: [{ post: id, why: 'Both are about hats.', close: how }]
	});
	const pairs = () => db.select().from(lookAlike);

	it('is asked in the queue, with the reason', async () => {
		const first = await write({ title: 'Hats fly away', at: later(-20 * DAY) });
		const second = await write({ title: 'Wind steals what I wear' });
		same = close(first);
		await all();
		const { now: here } = await readQueue(db, people.moderator, [], now);
		expect(here).toMatchObject({
			id: second,
			item: { is: 'double', pair: { why: 'Both are about hats.', shared: [] } }
		});
		await keepApart(db, people.moderator, second, first, now);
		expect(await queue()).toBeUndefined();
	});

	it('is not asked when it is only nearly the same, nor twice for the same two', async () => {
		const first = await write({ title: 'Hats fly away' });
		const second = await write({ title: 'Wind steals what I wear' });
		same = close(first, 'maybe');
		await next();
		await next();
		expect(await pairs()).toEqual([]);

		await db.delete(aiLook);
		// Each one is said to be the same as the other. A post is never one of those it is compared with.
		same = { same: [first, second].map((post) => ({ post, why: 'Hats.', close: 'very' })) };
		await all();
		expect(await pairs()).toMatchObject([{ postId: first, otherId: second }]);
	});

	it('is not asked again when the AI said it while they wrote', async () => {
		const first = await write({ title: 'Hats fly away', at: later(-20 * DAY) });
		const details = { body: 'x', steps: '', viewer: '', why: '' };
		const second = await addPost(
			db,
			people.resident.id,
			{ kind: 'problem', title: 'Wind steals what I wear', ...details },
			[],
			{ same: [{ id: first, very: true, why: 'Hats, both.' }] }
		);
		await db.update(post).set({ createdAt: now }).where(eq(post.id, second));
		expect(await pairs()).toMatchObject([{ postId: second, otherId: first, why: 'Hats, both.' }]);
		await all();
		expect(asked).toHaveLength(1);
		expect(asked[0]).toContain('The post:');
	});
});

describe('what may be spam', () => {
	const suspect = async (more: Written = {}) => {
		const id = await write(more);
		look = { ...nothing, spam: 'It sells hats.' };
		await all();
		look = nothing;
		return id;
	};

	it('is asked to the moderators, with why', async () => {
		const id = await suspect();
		expect(await queue()).toEqual({ id, is: 'spam', count: 1 });
		expect((await readQueue(db, people.moderator, [], now)).now?.item).toMatchObject({
			why: 'It sells hats.'
		});
		expect(await queue('qa')).toBeUndefined();
		expect(await queue('resident')).toBeUndefined();
	});

	it('is hidden as from its page, with Undo for an hour', async () => {
		const id = await suspect();
		const done = await hideSpam(db, people.moderator, id, now);
		expect(done).toMatchObject({ what: 'hide', post: { id } });
		expect(await queue()).toBeUndefined();
		expect(await readPost(db, 'problems', id)).toBeUndefined();
		expect((await readActivity(db, 1)).rows[0]?.deed).toMatchObject({ is: 'hide', post: { id } });

		expect(await undoDecision(db, people.founder, done!.id, now)).toBeUndefined();
		expect(
			await undoDecision(db, people.moderator, done!.id, later(UNDO_LASTS + 1))
		).toBeUndefined();
		expect(await undoDecision(db, people.moderator, done!.id, now)).toMatchObject({ what: 'hide' });
		expect(await readPost(db, 'problems', id)).toBeDefined();
		expect(await queue()).toMatchObject({ id, is: 'spam' });
	});

	it('is fine once and for all, unless that is taken back', async () => {
		const id = await suspect();
		const done = await notSpam(db, people.moderator, id, now);
		expect(done).toMatchObject({ what: 'not-spam' });
		expect(await queue()).toBeUndefined();
		// Someone else is too late.
		expect(await hideSpam(db, people.founder, id, now)).toBeUndefined();
		expect(await notSpam(db, people.founder, id, now)).toBeUndefined();
		await undoDecision(db, people.moderator, done!.id, now);
		expect(await queue()).toMatchObject({ id, is: 'spam' });
	});

	it('is not asked about what a moderator published, before or since', async () => {
		const id = await write({ hidden: 'held' });
		await decideHeld(db, people.moderator, id, 'publish', now);
		look = { ...nothing, spam: 'It sells hats.' };
		await all();
		expect(await queue()).toBeUndefined();

		const other = await suspect();
		await setPostHidden(db, people.moderator, 'problems', other, true, now);
		await setPostHidden(db, people.founder, 'problems', other, false, now);
		expect(await queue()).toBeUndefined();
	});

	it('is asked again when its author changed it after the answer', async () => {
		const fine = await suspect();
		await notSpam(db, people.moderator, fine, now);
		await correct(fine, 'Hats, cheap', later(HOUR));
		look = { ...nothing, spam: 'It sells hats.' };
		await all(later(HOUR));
		expect(await queue()).toMatchObject({ id: fine, is: 'spam' });
		expect(await notSpam(db, people.moderator, fine, later(2 * HOUR))).toBeDefined();
		expect(await queue()).toBeUndefined();
	});

	it('is asked to a founder only when the team wrote it, and never to its author', async () => {
		const id = await suspect({ by: people.community });
		expect(await queue()).toBeUndefined();
		expect(await hideSpam(db, people.moderator, id, now)).toBeUndefined();
		expect(await notSpam(db, people.moderator, id, now)).toBeUndefined();
		expect(await queue('founder')).toMatchObject({ id, is: 'spam' });
		await db.delete(post);
		await suspect({ by: people.founder });
		expect(await queue('founder')).toBeUndefined();
	});

	it('comes after the two that look the same, one question at a time', async () => {
		const first = await write({ title: 'Hats fly away in the wind' });
		const id = await suspect({ title: 'Hats fly away in the wind' });
		expect(await queue()).toMatchObject({ id, is: 'double', count: 2 });
		await keepApart(db, people.moderator, id, first, now);
		expect(await queue()).toMatchObject({ id: first, is: 'spam' });
	});
});

describe('a picture that may be for adults', () => {
	const suspect = async () => {
		const id = await write({ pictures: [drawn(1), drawn(2, true), drawn(3)] });
		// The second one that it gets: the author marked the one between.
		look = { ...nothing, adult: [2] };
		await all();
		const rows = await db
			.select()
			.from(picture)
			.where(eq(picture.postId, id))
			.orderBy(picture.place);
		return { id, last: rows[2]!.id };
	};
	const isAdult = async (id: string) =>
		(await db.select({ adult: picture.adult }).from(picture).where(eq(picture.id, id)))[0]?.adult;

	it('is shown to the moderators, who mark it, with Undo', async () => {
		const { id, last } = await suspect();
		expect((await readQueue(db, people.moderator, [], now)).now).toMatchObject({
			id,
			item: { is: 'adult', picture: { id: last, adult: false } }
		});
		expect(await queue('qa')).toBeUndefined();
		expect(await isAdult(last)).toBe(false);

		const done = await decidePicture(db, people.moderator, id, last, 'adult', now);
		expect(done).toMatchObject({ what: 'adult', post: { id } });
		expect(await isAdult(last)).toBe(true);
		expect(await queue()).toBeUndefined();
		await undoDecision(db, people.moderator, done!.id, now);
		expect(await isAdult(last)).toBe(false);
		expect(await queue()).toMatchObject({ id, is: 'adult' });
	});

	it('is fine once and for all', async () => {
		const { id, last } = await suspect();
		const done = await decidePicture(db, people.moderator, id, last, 'not-adult', now);
		expect(done).toMatchObject({ what: 'not-adult' });
		expect(await queue()).toBeUndefined();
		expect(await isAdult(last)).toBe(false);
		expect(await decidePicture(db, people.founder, id, last, 'adult', now)).toBeUndefined();
		await undoDecision(db, people.moderator, done!.id, now);
		expect(await queue()).toMatchObject({ is: 'adult' });
	});

	it('is only one that is asked about', async () => {
		const { id, last } = await suspect();
		for (const [about, one] of [
			[id, 'not a picture'],
			[id, '00000000-0000-4000-8000-000000000000'],
			[id + 1000, last]
		] as const) {
			expect(await decidePicture(db, people.moderator, about, one, 'adult', now)).toBeUndefined();
		}
	});

	it('is still asked about once its post is part of another one', async () => {
		const into = await write();
		const { id, last } = await suspect();
		await mergePosts(db, people.moderator, id, into, now);
		expect(await queue()).toMatchObject({ id: into, is: 'adult' });
		const done = await decidePicture(db, people.moderator, into, last, 'adult', now);
		expect(done?.post.id).toBe(into);
	});
});

describe('a post in another language', () => {
	it('is there in English, and nothing a resident reads has it', async () => {
		const id = await write({ title: 'Le chapeau vole', body: 'Il **vole**.', steps: 'Le mettre.' });
		look = {
			spam: 'It sells hats.',
			adult: [],
			english: {
				title: 'The hat flies',
				body: 'It **flies**.',
				steps: 'Put it on.',
				why: 'Made up'
			}
		};
		await all();
		const english = (await readInEnglish(db, [id])).get(id);
		expect(english).toMatchObject({ title: 'The hat flies', excerpt: 'It flies.', why: [] });
		expect(english?.steps).toHaveLength(1);

		const search = { text: '', sort: 'new', rows: 100 } as const;
		const seen = JSON.stringify([
			await readPost(db, 'problems', id, people.resident.id),
			await readBoard(db, 'problems', search, people.resident.id)
		]);
		expect(seen).toContain('Le chapeau vole');
		expect(seen).not.toMatch(/flies|sells hats|Put it on/);
	});

	it('is not there for one that is in English', async () => {
		const id = await write();
		await all();
		expect((await readInEnglish(db, [id])).size).toBe(0);
		expect((await readInEnglish(db, [])).size).toBe(0);
	});
});
