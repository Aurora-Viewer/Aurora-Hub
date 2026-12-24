import { WAY_OUT } from '$app/env/private';
import { eq, sql } from 'drizzle-orm';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { AiState } from '../../ai.ts';
import { keepChange } from '../activity.ts';
import type { Database } from '../db/index.ts';
import { aiMonth, setting } from '../db/schema.ts';
import { hubKey, keepSecret, readSecret } from '../sealed.ts';
import { readSettings } from '../settings.ts';
import { SiteAway, throughFiles, type WayOut } from '../way-out.ts';
import { AiRefused, askClaude, HOST, mostOf, tryKey, type Question } from './claude.ts';

// The key of the team's account at Anthropic, and what was spent with it. The hub never needs the AI:
// when there is none, or when something is wrong, whoever asks gets nothing and goes on without.

const KEY = 'ai-key';
const MILLION = 1_000_000;
const MINUTE = 60 * 1000;
/** After Claude refused, the hub does not ask again before this. */
const REST = 10 * MINUTE;

export interface AiMeans {
	out: WayOut;
	/** What locks the team's key in the database. */
	key: Buffer;
}

/** Nothing on a server that was not installed again since: docs/SERVER.md. */
export async function readAiMeans(): Promise<AiMeans | undefined> {
	const key = await hubKey();
	if (!key) return undefined;
	if (import.meta.env.DEV) {
		const { pretendClaude } = await import('./pretend.ts');
		const out: WayOut = async (host, asked) => {
			// Long enough to see that the page looks for something. Nobody waits for the rest.
			if ((asked.patience ?? 0) < MINUTE) await wait(700);
			return pretendClaude(host, asked);
		};
		return { out, key };
	}
	if (!WAY_OUT) return undefined;
	const there = await access(join(WAY_OUT, HOST)).then(
		() => true,
		() => false
	);
	return there ? { out: throughFiles(WAY_OUT), key } : undefined;
}

// How it went the last time. There is one hub at a time.
let trouble: { is: 'key' | 'credit' | 'silent'; since: number } | undefined;

const monthOf = (now: Date) => now.toISOString().slice(0, 7);

// Several questions can be under way at once: what they may cost at most counts before each one goes, and
// so does what the last ones cost. In millionths of a dollar.
let underWay = 0;
let paid = 0;

/** What was spent this month, in dollars. */
async function readSpent(db: Database, now: Date): Promise<number> {
	const [row] = await db
		.select({ spent: aiMonth.spent })
		.from(aiMonth)
		.where(eq(aiMonth.month, monthOf(now)));
	return (row?.spent ?? 0) / MILLION;
}

async function spend(db: Database, cost: number, now: Date): Promise<void> {
	const spent = Math.ceil(cost);
	await db
		.insert(aiMonth)
		.values({ month: monthOf(now), spent, asked: 1 })
		.onConflictDoUpdate({
			target: aiMonth.month,
			set: { spent: sql`${aiMonth.spent} + ${spent}`, asked: sql`${aiMonth.asked} + 1` }
		});
}

/** Whether a founder connected it. */
export async function hasAi(db: Database): Promise<boolean> {
	return (await db.$count(setting, eq(setting.name, KEY))) > 0;
}

/** Tries a key, then keeps it. It gives why it does not. */
export async function connectAi(
	db: Database,
	{ out, key }: AiMeans,
	by: { id: string },
	typed: string,
	now = new Date()
): Promise<'connected' | 'key' | 'credit' | 'silent'> {
	if (!/^sk-ant-[\w-]{8,300}$/.test(typed)) return 'key';
	try {
		await tryKey(out, typed);
	} catch (reason) {
		if (reason instanceof AiRefused) return reason.why;
		if (reason instanceof SiteAway) return 'silent';
		throw reason;
	}
	await db.transaction(async (step) => {
		await keepSecret(step, key, KEY, typed);
		await keepChange(step, by, { what: 'ai', before: '', after: 'connected' }, now);
	});
	trouble = undefined;
	return 'connected';
}

/** Forgets the key. What was spent this month stays: the limit is for the month. */
export async function disconnectAi(
	db: Database,
	by: { id: string },
	now = new Date()
): Promise<void> {
	await db.transaction(async (step) => {
		const gone = await step
			.delete(setting)
			.where(eq(setting.name, KEY))
			.returning({ name: setting.name });
		if (gone.length === 0) return;
		await keepChange(step, by, { what: 'ai', before: 'connected', after: '' }, now);
	});
}

/** What Settings shows. */
export async function readAiState(
	db: Database,
	means: AiMeans | undefined,
	now = new Date()
): Promise<AiState> {
	if (!means) return { is: 'unreachable' };
	const typed = await readSecret(db, means.key, KEY);
	if (!typed) return { is: 'none' };
	const [spent, settings] = await Promise.all([readSpent(db, now), readSettings(db)]);
	const why = spent >= settings['ai-dollars'] ? 'spent' : trouble?.is;
	return { is: 'connected', end: typed.slice(-4), spent, ...(why && { trouble: why }) };
}

/**
 * The key, when the hub may ask: not just after Claude refused, nor over the limit of the month. What the
 * question may cost is then set aside.
 */
async function readyKey(
	db: Database,
	means: AiMeans | undefined,
	now: Date,
	most = 0
): Promise<string | undefined> {
	const typed = means && (await readSecret(db, means.key, KEY));
	const refused = trouble && trouble.is !== 'silent' ? trouble.since : -Infinity;
	if (!typed || now.getTime() - refused < REST) return undefined;
	const before = paid;
	const [spent, settings] = await Promise.all([readSpent(db, now), readSettings(db)]);
	// The database may have answered before it heard of a question that has just ended.
	const others = underWay + paid - before;
	if (spent + others / MILLION >= settings['ai-dollars']) return undefined;
	underWay += most;
	return typed;
}

export const mayAsk = async (db: Database, means: AiMeans | undefined, now: Date) =>
	(await readyKey(db, means, now)) !== undefined;

/**
 * What comes back: "off" when the hub may not ask, "silent" when it asked and nobody answered, and
 * "nothing" when it has no answer it can read. Only that one cost something.
 */
export type Heard = { answer: unknown } | 'nothing' | 'silent' | 'off';

/** Asks the AI, and counts what it cost. */
export async function askAi(
	db: Database,
	means: AiMeans | undefined,
	question: Question,
	now = new Date()
): Promise<Heard> {
	const most = mostOf(question);
	const typed = await readyKey(db, means, now, most);
	if (!means || !typed) return 'off';
	try {
		const { answer, cost } = await askClaude(means.out, typed, question);
		trouble = undefined;
		await spend(db, cost, now);
		paid += cost;
		return answer === undefined ? 'nothing' : { answer };
	} catch (reason) {
		const is = reason instanceof AiRefused ? reason.why : 'silent';
		if (trouble?.is !== is) console.error('AI:', reason instanceof Error ? reason.message : reason);
		trouble = { is, since: now.getTime() };
		return is === 'silent' ? 'silent' : 'off';
	} finally {
		underWay -= most;
	}
}
