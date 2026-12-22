import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../db/index.ts';
import { person, session, setting, signInCode } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { checkCode, readSentCode, sendCode, TRIES } from './codes.ts';
import { isLoginObject, OBJECT_KEY, readCall } from './object.ts';
import { ObjectAway, type Avatar, type InWorld } from './relay.ts';
import { fingerprint, newCode } from './secret.ts';
import {
	closeOthers,
	closeSession,
	openSession,
	readSession,
	readSessions,
	SESSION_LASTS
} from './sessions.ts';

const MINUTE = 60_000;
const START = new Date('2026-12-22T12:00:00Z');
const after = (minutes: number) => new Date(START.getTime() + minutes * MINUTE);

let db: Database;
beforeAll(async () => {
	db = await openForTests();
}, 60_000);

/** An avatar nobody else in these tests has, and a Second Life that knows only them. */
function someone(username = 'nova.wren') {
	const avatar: Avatar = { key: randomUUID(), username };
	const said: string[] = [];
	const inWorld: InWorld = {
		who: (name) => Promise.resolve(name === username ? avatar : null),
		tell: (key, text) => {
			said.push(`${key} ${text}`);
			return Promise.resolve();
		},
		// A code never waits.
		tellLater: () => Promise.reject(new ObjectAway()),
		presence: () => ({ here: true, last: undefined })
	};
	const send = async (now = START, code = '482913') =>
		sendCode(db, inWorld, username, (shown) => `Code ${shown}`, { code, now });
	const sent = async (now = START, code = '482913') => {
		const result = await send(now, code);
		if (!('ticket' in result)) throw new Error('No code was sent');
		return result.ticket;
	};
	return { avatar, said, inWorld, send, sent };
}

describe('a code', () => {
	it('is said to the avatar, and signs in the browser that asked', async () => {
		const { avatar, said, sent } = someone();
		const ticket = await sent();
		expect(said).toEqual([`${avatar.key} Code 482 913`]);
		expect(await readSentCode(db, ticket, START)).toMatchObject({
			username: 'nova.wren',
			state: 'open'
		});
		expect(await checkCode(db, ticket, '482913', after(9))).toEqual({ avatar });
	});

	it('is useless in another browser', async () => {
		const { sent } = someone();
		await sent();
		expect(await checkCode(db, 'another ticket', '482913', START)).toEqual({ why: 'over' });
	});

	it('works once', async () => {
		const { sent } = someone();
		const ticket = await sent();
		const twice = await Promise.all([
			checkCode(db, ticket, '482913', START),
			checkCode(db, ticket, '482913', START)
		]);
		expect(twice.filter((result) => 'avatar' in result)).toHaveLength(1);
		expect(await checkCode(db, ticket, '482913', START)).toEqual({ why: 'over' });
	});

	it('lasts 10 minutes', async () => {
		const { sent } = someone();
		const ticket = await sent();
		expect(await checkCode(db, ticket, '482913', after(10))).toEqual({ why: 'over' });
		expect(await readSentCode(db, ticket, after(10))).toMatchObject({ state: 'over' });
	});

	it('is locked after too many wrong ones, even for the right one, and no other is sent', async () => {
		const { sent, send } = someone();
		const ticket = await sent();
		for (let left = TRIES - 1; left > 0; left--) {
			expect(await checkCode(db, ticket, '000000', after(5))).toEqual({
				why: 'wrong',
				triesLeft: left
			});
		}
		expect(await checkCode(db, ticket, '000000', after(5))).toEqual({ why: 'locked' });
		expect(await checkCode(db, ticket, '482913', after(5))).toEqual({ why: 'locked' });
		expect(await send(after(6))).toEqual({ why: 'too-many', minutes: 9 });
		expect(await send(after(15))).toHaveProperty('ticket');
	});

	it('is right at the last try', async () => {
		const { avatar, sent } = someone();
		const ticket = await sent();
		for (let turn = 1; turn < TRIES; turn++) await checkCode(db, ticket, '000000', START);
		expect(await checkCode(db, ticket, '482913', START)).toEqual({ avatar });
	});

	it('is sent three times an hour, then not for a while', async () => {
		const { said, send } = someone();
		for (const minute of [0, 1, 2]) expect(await send(after(minute))).toHaveProperty('ticket');
		expect(await send(after(3))).toEqual({ why: 'too-many', minutes: 57 });
		expect(said).toHaveLength(3);
		expect(await send(after(60))).toHaveProperty('ticket');
	});

	it('is sent ten times a day, whatever the hour', async () => {
		const { send } = someone();
		for (let turn = 0; turn < 10; turn++) await send(after(turn * 61));
		expect(await send(after(10 * 61))).toMatchObject({ why: 'too-many' });
	});

	it('does not count the ones that served', async () => {
		const { sent } = someone();
		for (let turn = 0; turn < 5; turn++) {
			const ticket = await sent();
			expect(await checkCode(db, ticket, '482913', START)).toHaveProperty('avatar');
		}
	});

	it('cannot be asked for ten times at once', async () => {
		const { send } = someone();
		const all = await Promise.all(Array.from({ length: 10 }, () => send()));
		expect(all.filter((result) => 'ticket' in result)).toHaveLength(3);
	});

	it('is not sent to a name nobody has', async () => {
		const { inWorld } = someone();
		expect(await sendCode(db, inWorld, 'nova.wrenn', String)).toEqual({ why: 'unknown' });
	});

	it('that nobody could say does not count', async () => {
		const { avatar, inWorld } = someone();
		const cut: InWorld = { ...inWorld, tell: () => Promise.reject(new ObjectAway()) };
		expect(await sendCode(db, cut, avatar.username, String)).toEqual({ why: 'away' });
		expect(await db.$count(signInCode, eq(signInCode.avatarKey, avatar.key))).toBe(0);
	});

	it('is six random digits, and is not kept as it is', async () => {
		expect(newCode()).toMatch(/^[0-9]{6}$/);
		const { avatar, sent } = someone();
		const ticket = await sent();
		const [kept] = await db.select().from(signInCode).where(eq(signInCode.avatarKey, avatar.key));
		expect(JSON.stringify(kept)).not.toContain('482913');
		expect(JSON.stringify(kept)).not.toContain(ticket);
	});
});

describe('a session', () => {
	it('says who it is, as a resident', async () => {
		const { avatar } = someone();
		const token = await openSession(db, avatar);
		expect(await readSession(db, token)).toMatchObject({
			person: { username: 'nova.wren', role: 'resident' }
		});
	});

	it('is one account for one avatar, whose name follows Second Life', async () => {
		const { avatar } = someone();
		const before = await readSession(db, await openSession(db, avatar));
		const renamed = await readSession(
			db,
			await openSession(db, { ...avatar, username: 'luna.wren' })
		);
		expect(renamed?.person).toEqual({ ...before?.person, username: 'luna.wren' });
	});

	it('never gives the account of a made-up person, nor of someone with the same name', async () => {
		const [madeUp] = await db.select().from(person).where(eq(person.username, 'juniper.vale'));
		const token = await openSession(db, someone('juniper.vale').avatar);
		expect((await readSession(db, token))?.person.id).not.toBe(madeUp?.id);
	});

	it('takes a new role at once, and keeps it when signing in again', async () => {
		const { avatar } = someone();
		const token = await openSession(db, avatar);
		await db.update(person).set({ role: 'qa' }).where(eq(person.avatarKey, avatar.key));
		expect((await readSession(db, token))?.person.role).toBe('qa');
		const again = await openSession(db, avatar);
		expect((await readSession(db, again))?.person.role).toBe('qa');
	});

	it('ends after 30 days without a visit, and each visit makes it last', async () => {
		const day = 24 * 60;
		const token = await openSession(db, someone().avatar, { now: START });
		expect(await readSession(db, token, after(30))).toMatchObject({ longer: false });
		expect(await readSession(db, token, after(29 * day))).toMatchObject({ longer: true });
		expect(await readSession(db, token, after(58 * day))).toMatchObject({ longer: true });
		expect(await readSession(db, token, after(88 * day))).toBeUndefined();
		expect(SESSION_LASTS).toBe(30 * day * MINUTE);
	});

	it('ends when the person signs out, there only', async () => {
		const { avatar } = someone();
		const [here, there] = [await openSession(db, avatar), await openSession(db, avatar)];
		await closeSession(db, here);
		expect(await readSession(db, here)).toBeUndefined();
		expect(await readSession(db, there)).toBeDefined();
	});

	it('says which device it is on, and follows it', async () => {
		const { avatar } = someone();
		const firefox =
			'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0';
		const token = await openSession(db, avatar, { country: 'FR', now: START });
		const { person: me } = (await readSession(db, token, after(1))) ?? {};
		const read = () => readSessions(db, me?.id ?? '', token, after(120));
		expect(await read()).toMatchObject([
			{ device: null, browser: null, country: 'FR', here: true }
		]);
		await readSession(db, token, after(120), firefox);
		expect(await read()).toMatchObject([
			{ device: 'computer', browser: 'Firefox', system: 'Windows', lastSeenAt: after(120) }
		]);
	});

	it('is in the list of its owner only, this browser first, then the last used', async () => {
		const { avatar } = someone();
		const [old, here, recent] = [
			await openSession(db, avatar, { now: after(0) }),
			await openSession(db, avatar, { now: after(1) }),
			await openSession(db, avatar, { now: after(2) })
		];
		await openSession(db, someone().avatar, { now: after(3) });
		const me = (await readSession(db, here, after(4)))?.person.id ?? '';
		const listed = await readSessions(db, me, here, after(4));
		expect(listed.map((one) => [one.here, one.lastSeenAt])).toEqual([
			[true, after(1)],
			[false, after(2)],
			[false, after(0)]
		]);
		// Nothing that could open it.
		for (const token of [old, here, recent]) {
			expect(JSON.stringify(listed)).not.toContain(fingerprint(token));
		}
		// Those that ended are not there.
		expect(await readSessions(db, me, here, after(31 * 24 * 60))).toEqual([]);
	});

	it('is ended from another browser, by its owner only', async () => {
		const { avatar } = someone();
		const [here, there, third] = [
			await openSession(db, avatar),
			await openSession(db, avatar),
			await openSession(db, avatar)
		];
		const me = (await readSession(db, here))?.person.id ?? '';
		const [mine, first] = await readSessions(db, me, here);
		const stranger = await openSession(db, someone().avatar);
		const other = (await readSession(db, stranger))?.person.id ?? '';

		expect(await closeOthers(db, other, stranger, first?.id)).toHaveLength(0);
		expect(await readSessions(db, me, here)).toHaveLength(3);
		// The one that asks has "Sign out" for that.
		expect(await closeOthers(db, me, here, mine?.id)).toHaveLength(0);
		expect(await closeOthers(db, me, here, first?.id)).toHaveLength(1);
		expect(await readSessions(db, me, here)).toHaveLength(2);
		expect(await closeOthers(db, me, here)).toHaveLength(1);
		expect(await readSession(db, there)).toBeUndefined();
		expect(await readSession(db, third)).toBeUndefined();
		expect(await readSession(db, here)).toBeDefined();
		expect(await readSession(db, stranger)).toBeDefined();
	});

	it('is not kept as it is', async () => {
		const token = await openSession(db, someone().avatar);
		expect(await db.$count(session, eq(session.tokenHash, token))).toBe(0);
		expect(await db.$count(session, eq(session.tokenHash, fingerprint(token)))).toBe(1);
	});
});

describe('the object that calls', () => {
	const id = randomUUID();
	const avatar = randomUUID();
	const call = (answer: unknown) => readCall({ key: 'k', answers: [answer] });

	it('is known by its key', async () => {
		expect(await isLoginObject(db, 'the key')).toBe(false);
		await db.insert(setting).values({ name: OBJECT_KEY, value: fingerprint('the key') });
		expect(await isLoginObject(db, 'the key')).toBe(true);
		expect(await isLoginObject(db, 'another')).toBe(false);
		expect(await isLoginObject(db, '')).toBe(false);
	});

	it('answers who has a name, or nobody', () => {
		expect(call({ id, avatar, username: 'Nova.Resident' })?.answers).toEqual([
			{ id, avatar: { key: avatar, username: 'nova' } }
		]);
		for (const nobody of ['', '00000000-0000-0000-0000-000000000000']) {
			expect(call({ id, avatar: nobody, username: '' })?.answers).toEqual([{ id, avatar: null }]);
		}
	});

	it('says how old the account is, when Second Life told it', () => {
		const who = { id, avatar, username: 'nova' };
		const read = (more: object) => call({ ...who, ...more })?.answers[0]?.avatar;
		expect(read({ born: '2026-12-19', paid: '0' })).toEqual({
			key: avatar,
			username: 'nova',
			born: '2026-12-19',
			paymentInfo: false
		});
		expect(read({ born: '2009-05-14', paid: '1' })).toMatchObject({ paymentInfo: true });
		// Anything else is unknown, and the sign-in goes on.
		expect(read({ born: 'yesterday', paid: 'no' })).toEqual({ key: avatar, username: 'nova' });
		expect(read({ born: '2026-19-99', paid: 0 })).toEqual({ key: avatar, username: 'nova' });
	});

	it.each([
		null,
		'text',
		{ id, avatar: 'x', username: 'nova' },
		{ id, avatar, username: '<b>' },
		{ id, avatar, username: '' },
		{ id: 1, avatar, username: 'nova' }
	])('is not understood when it says %j', (answer) => {
		expect(call(answer)).toBeUndefined();
	});

	it.each([undefined, null, [], {}, { key: 'k' }, { answers: [] }, { key: 1, answers: [] }])(
		'is not understood when its whole call is %j',
		(body) => {
			expect(readCall(body)).toBeUndefined();
		}
	);
});
