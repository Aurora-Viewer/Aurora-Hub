import { eq } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { receiveCrash } from '../crashes/arrive.ts';
import { EXAMPLE, mustRead, newReport, row } from '../crashes/fixtures.ts';
import type { Database } from '../db/index.ts';
import { crash, person } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import type { WayOut } from '../way-out.ts';
import { connectAi, type AiMeans } from './connection.ts';
import { nameNextCrash, readCrashName } from './crash.ts';

const HOUR = 60 * 60 * 1000;
const now = new Date('2026-06-15T12:00:00Z');
const later = (more: number) => new Date(now.getTime() + more);

let db: Database;
const asked: string[] = [];
let said: unknown;
const answer = (body: object) => ({
	status: 200,
	headers: { 'content-type': 'application/json' },
	text: JSON.stringify(body)
});
const claude: WayOut = (_, one) => {
	if (one.path.startsWith('/v1/models/')) return Promise.resolve(answer({ type: 'model' }));
	const { messages } = JSON.parse(one.body ?? '') as {
		messages: { content: { text: string }[] }[];
	};
	asked.push(messages[0]?.content.at(-1)?.text ?? '');
	return Promise.resolve(
		answer({
			type: 'message',
			content: [{ type: 'text', text: JSON.stringify(said) }],
			stop_reason: 'end_turn',
			usage: { input_tokens: 100, output_tokens: 100 }
		})
	);
};
const means: AiMeans = { key: randomBytes(32), out: claude };

beforeAll(async () => {
	db = await openForTests();
	const [founder] = await db
		.insert(person)
		.values({ username: 'ada.stone', role: 'founder' })
		.returning({ id: person.id });
	await connectAi(db, means, { id: founder?.id ?? '' }, 'sk-ant-made-up-key');
}, 60_000);

beforeEach(async () => {
	await db.delete(crash);
	asked.length = 0;
	said = { title: 'The driver resets the card.', says: 'All of them say a hang.' };
});

const send = (text: string) => receiveCrash(db, mustRead(text), now);
const lost = (seconds: number) =>
	newReport('GPU device lost', [], row('Session duration', `${String(seconds)} s`));
const kept = async (id: number) => (await db.select().from(crash).where(eq(crash.id, id)))[0];

describe('the title of a group', () => {
	it('is asked once, for the one with the most reports first', async () => {
		const other = await send(EXAMPLE);
		const most = await send(lost(1));
		await send(lost(2));
		expect(await nameNextCrash(db, means, now)).toBe(true);
		expect(await kept(most.crashId)).toMatchObject({
			aiTitle: 'The driver resets the card',
			aiSays: 'All of them say a hang.'
		});
		expect(await nameNextCrash(db, means, now)).toBe(true);
		expect(await kept(other.crashId)).toMatchObject({ aiTitle: 'The driver resets the card' });
		expect(await nameNextCrash(db, means, now)).toBe(false);
		expect(asked).toHaveLength(2);
		// What it goes by, and nothing of the reports themselves.
		expect(asked[0]).toContain('"where":["GPU device lost","NVIDIA RTX 40"');
		expect(asked.join()).not.toMatch(/RTX 4070|abcdef0123|7800X3D/);
	});

	it('is asked again later when nothing came, then not any more', async () => {
		said = { says: 'No title.' };
		const { crashId } = await send(EXAMPLE);
		expect(await nameNextCrash(db, means, now)).toBe(true);
		expect(await nameNextCrash(db, means, later(HOUR / 2))).toBe(false);
		expect(await nameNextCrash(db, means, later(2 * HOUR))).toBe(true);
		expect(await nameNextCrash(db, means, later(30 * HOUR))).toBe(true);
		expect(await nameNextCrash(db, means, later(300 * HOUR))).toBe(false);
		expect(await kept(crashId)).toMatchObject({ aiTitle: null, tries: 3 });
	});

	it('is not asked for hundreds of groups in a day', async () => {
		const many = Array.from({ length: 31 }, (_, turn) => ({
			signature: `made-up ${String(turn)}`,
			kind: 'freeze' as const,
			firstAt: now,
			lastAt: now
		}));
		await db.insert(crash).values(many);
		let named = 0;
		while (await nameNextCrash(db, means, now)) named++;
		expect(named).toBe(30);
		expect(await nameNextCrash(db, means, later(25 * HOUR))).toBe(true);
	});

	it('is nobody’s when the hub has no AI', async () => {
		const { crashId } = await send(EXAMPLE);
		expect(await nameNextCrash(db, undefined, now)).toBe(false);
		expect(await kept(crashId)).toMatchObject({ tries: 0 });
	});
});

it('takes only a title that makes sense', () => {
	expect(readCrashName(undefined)).toBeUndefined();
	expect(readCrashName({ title: ' ', says: 'x' })).toBeUndefined();
	expect(readCrashName({ title: 'A\nB', says: 4 })).toEqual({ title: 'A B', says: null });
	expect(readCrashName({ title: 'a'.repeat(500), says: '' })?.title).toHaveLength(120);
});
