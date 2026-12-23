import { and, asc, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import type { Database } from '../db/index.ts';
import { signInCode } from '../db/schema.ts';
import { homeOf } from '../limit.ts';
import { findBrowser } from './browsers.ts';
import { ObjectAway, type Avatar, type InWorld } from './relay.ts';
import { fingerprint, newCode, newSecret } from './secret.ts';

// The code said in Second Life. It only works in the browser that asked for it: that browser keeps
// a secret, the "ticket", and the database has the fingerprint of the ticket and of the code with
// it. So a code seen by someone else is useless, and only the newest one works.
//
// Anyone can type the name of anyone, so what a stranger does must not keep the avatar out. The limits
// are those of whoever asks: a browser where this avatar signed in before, or else a home. All the
// strangers together have one more, so that nobody is sent code after code.

const MINUTE = 60_000;
const DAY = 24 * 60;
export const CODE_LASTS = 10 * MINUTE;
/** After too many wrong codes. */
const LOCK_LASTS = 10 * MINUTE;
export const TRIES = 5;

interface Limit {
	most: number;
	minutes: number;
}
/** For one avatar, those that served not counted: signing in on three devices is fine. */
const FOR_ONE: Limit[] = [
	{ most: 3, minutes: 60 },
	{ most: 6, minutes: DAY }
];
/** Twice as many, so that one stranger always leaves some to the others. */
const FOR_STRANGERS: Limit[] = [
	{ most: 6, minutes: 60 },
	{ most: 12, minutes: DAY }
];

/** Who asks for a code, whatever name they type. */
export interface Asker {
	address: string;
	/** What their browser keeps once someone signed in there: browsers.ts. */
	browser?: string | undefined;
}

/** The codes each home asked for in a day. Kept in memory: no address is ever written down. */
export const askedFrom = new Map<string, { code: string; at: number }[]>();

/** After a day, a code counts for nothing any more, nor does the address it was asked from. */
export async function eraseOldCodes(db: Database, now: Date): Promise<void> {
	const dayAgo = now.getTime() - DAY * MINUTE;
	for (const [home, codes] of askedFrom) {
		const recent = codes.filter(({ at }) => at > dayAgo);
		if (recent.length > 0) askedFrom.set(home, recent);
		else askedFrom.delete(home);
	}
	await db.delete(signInCode).where(lte(signInCode.createdAt, new Date(dayAgo)));
}

export type SendResult =
	{ ticket: string } | { why: 'unknown' | 'away' } | { why: 'too-many'; minutes: number };

/** Finds the avatar who has this name, and has a code said to them. */
export async function sendCode(
	db: Database,
	inWorld: InWorld,
	username: string,
	asker: Asker,
	message: (code: string) => string,
	{ code = newCode(), now = new Date() } = {}
): Promise<SendResult> {
	const ticket = newSecret();
	try {
		const avatar = await inWorld.who(username);
		if (!avatar) return { why: 'unknown' };
		const minutes = await keepCode(db, avatar, asker, ticket, code, now);
		if (minutes) return { why: 'too-many', minutes };
		await inWorld.tell(avatar.key, message(`${code.slice(0, 3)} ${code.slice(3)}`));
		return { ticket };
	} catch (problem) {
		if (!(problem instanceof ObjectAway)) throw problem;
		// Never said, so it does not count.
		await db.delete(signInCode).where(eq(signInCode.ticketHash, fingerprint(ticket)));
		return { why: 'away' };
	}
}

/** How many minutes to wait when these codes, the oldest first, are enough of them. */
function waitFor(codes: { createdAt: Date }[], limits: Limit[], now: Date): number | undefined {
	for (const { most, minutes } of limits) {
		const since = now.getTime() - minutes * MINUTE;
		const recent = codes.filter(({ createdAt }) => createdAt.getTime() > since);
		// Once enough of them are old enough.
		const last = recent.at(-most);
		if (last) return Math.ceil((last.createdAt.getTime() - since) / MINUTE);
	}
	return undefined;
}

/** Keeps the code, or says how many minutes to wait when whoever asks had enough of them. */
async function keepCode(
	db: Database,
	avatar: Avatar,
	{ address, browser }: Asker,
	ticket: string,
	code: string,
	now: Date
): Promise<number | undefined> {
	return db.transaction(async (step) => {
		// One at a time for each avatar, so that ten questions at once do not get ten codes.
		await step.execute(sql`select pg_advisory_xact_lock(hashtext(${avatar.key}))`);

		// The browser can send anything as its mark, nothing too.
		const known = browser ? await findBrowser(step, browser, avatar.key, now) : undefined;
		const home = homeOf(address);
		const fromHome = new Set(askedFrom.get(home)?.map(({ code }) => code));
		const codes = await step
			.select()
			.from(signInCode)
			.where(and(eq(signInCode.avatarKey, avatar.key), isNull(signInCode.usedAt)))
			.orderBy(asc(signInCode.createdAt));
		const ofStrangers = codes.filter((one) => one.browserHash === null);
		const theirs = known
			? codes.filter((one) => one.browserHash === known)
			: ofStrangers.filter((one) => fromHome.has(one.ticketHash));

		const locked = theirs.find((one) => one.triesLeft === 0 && one.expiresAt > now);
		if (locked) return Math.ceil((locked.expiresAt.getTime() - now.getTime()) / MINUTE);
		const wait =
			waitFor(theirs, FOR_ONE, now) ??
			(known ? undefined : waitFor(ofStrangers, FOR_STRANGERS, now));
		if (wait) return wait;

		const ticketHash = fingerprint(ticket);
		const before = askedFrom.get(home) ?? [];
		askedFrom.set(home, [...before, { code: ticketHash, at: now.getTime() }]);
		await step.insert(signInCode).values({
			ticketHash,
			codeHash: fingerprint(ticket + code),
			browserHash: known,
			avatarKey: avatar.key,
			username: avatar.username,
			born: avatar.born,
			paymentInfo: avatar.paymentInfo,
			triesLeft: TRIES,
			createdAt: now,
			expiresAt: new Date(now.getTime() + CODE_LASTS)
		});
		return undefined;
	});
}

export interface SentCode {
	username: string;
	sentAt: Date;
	/** "locked": too many wrong codes, until `until`. */
	state: 'open' | 'locked' | 'over';
	until: Date;
}

/** Where a browser stands, from its ticket. */
export async function readSentCode(
	db: Database,
	ticket: string,
	now = new Date()
): Promise<SentCode | undefined> {
	const [sent] = await db
		.select()
		.from(signInCode)
		.where(and(eq(signInCode.ticketHash, fingerprint(ticket)), isNull(signInCode.usedAt)));
	if (!sent) return undefined;
	const { username, createdAt, expiresAt, triesLeft } = sent;
	const state = expiresAt <= now ? 'over' : triesLeft === 0 ? 'locked' : 'open';
	return { username, sentAt: createdAt, state, until: expiresAt };
}

export type CheckResult =
	{ avatar: Avatar } | { why: 'wrong'; triesLeft: number } | { why: 'locked' | 'over' };

export async function checkCode(
	db: Database,
	ticket: string,
	code: string,
	now = new Date()
): Promise<CheckResult> {
	const mine = eq(signInCode.ticketHash, fingerprint(ticket));
	// The try is counted before the code is looked at, so that many at once get no extra ones.
	const [tried] = await db
		.update(signInCode)
		.set({ triesLeft: sql`${signInCode.triesLeft} - 1` })
		.where(
			and(
				mine,
				gt(signInCode.triesLeft, 0),
				gt(signInCode.expiresAt, now),
				isNull(signInCode.usedAt)
			)
		)
		.returning();
	if (!tried) {
		const sent = await readSentCode(db, ticket, now);
		return { why: sent?.state === 'locked' ? 'locked' : 'over' };
	}
	if (tried.codeHash !== fingerprint(ticket + code)) {
		if (tried.triesLeft > 0) return { why: 'wrong', triesLeft: tried.triesLeft };
		await db
			.update(signInCode)
			.set({ expiresAt: new Date(now.getTime() + LOCK_LASTS) })
			.where(mine);
		return { why: 'locked' };
	}
	const used = await db
		.update(signInCode)
		.set({ usedAt: now })
		.where(and(mine, isNull(signInCode.usedAt)))
		.returning({ avatarKey: signInCode.avatarKey });
	if (used.length === 0) return { why: 'over' };
	return {
		avatar: {
			key: tried.avatarKey,
			username: tried.username,
			born: tried.born ?? undefined,
			paymentInfo: tried.paymentInfo ?? undefined
		}
	};
}
