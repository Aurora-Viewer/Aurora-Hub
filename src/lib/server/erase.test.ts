import { randomUUID } from 'node:crypto';
import { and, eq, type SQL } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from './db/index.ts';
import {
	agentToken,
	block,
	blogPost,
	blogText,
	calendarEvent,
	comment,
	crash,
	crashReport,
	feedComment,
	feedPost,
	githubAccount,
	knownBrowser,
	message,
	person,
	photo,
	post,
	pull,
	request,
	session,
	signInCode,
	task,
	taskComment
} from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { eraseOld, startErasing } from './erase.ts';
import { HourlyLimit } from './limit.ts';
import { askedFrom } from './sign-in/codes.ts';

const SECOND = 1000;
const HOUR = 3600 * SECOND;
const DAY = 24 * HOUR;
/** When its time began: it was removed, closed or last used. */
const START = new Date('2026-06-15T12:00:00Z');
const after = (time: number) => new Date(START.getTime() + time);

let db: Database;
let nova: string;
let postId: number;
let taskId: number;

beforeAll(async () => {
	db = await openForTests();
	const [one] = await db
		.insert(person)
		.values({ username: 'nova.test' })
		.returning({ id: person.id });
	nova = one?.id ?? '';
	const [about] = await db
		.insert(post)
		.values({ kind: 'problem', title: 'Written about', body: 'x' })
		.returning({ id: post.id });
	postId = about?.id ?? 0;
	const [work] = await db.insert(task).values({ title: 'To do' }).returning({ id: task.id });
	taskId = work?.id ?? 0;
	await db.insert(githubAccount).values({ personId: nova, githubId: 9001, login: 'nova' });
}, 60_000);

/** How many are left of what was just added. */
type Left = () => Promise<number>;
const left =
	(table: PgTable, where: SQL | undefined): Left =>
	() =>
		db.$count(table, where);
const idOf = ([one]: { id: number }[]) => one?.id ?? 0;

const removed = { body: 'Gone', removedAt: START };
const code = { codeHash: 'x', username: 'juniper.test', triesLeft: 3, expiresAt: START };
const token = { name: 'Agent', writes: false };
const rude = { fault: 'rude' } as const;

async function addFeedPost(values: { body: string; removedAt?: Date }) {
	return idOf(await db.insert(feedPost).values(values).returning({ id: feedPost.id }));
}
async function addBlogPost(removedAt?: Date) {
	return idOf(await db.insert(blogPost).values({ removedAt }).returning({ id: blogPost.id }));
}
async function addBlock(values: Partial<typeof block.$inferInsert>): Promise<Left> {
	const made = await db
		.insert(block)
		.values({ ...rude, ...values })
		.returning({ id: block.id });
	return left(block, eq(block.id, idOf(made)));
}

const KINDS: [what: string, lasts: number, add: () => Promise<Left>][] = [
	[
		'a removed comment',
		HOUR,
		async () => {
			const values = { ...removed, postId };
			const made = await db.insert(comment).values(values).returning({ id: comment.id });
			return left(comment, eq(comment.id, idOf(made)));
		}
	],
	[
		'a removed comment of a task',
		HOUR,
		async () => {
			const values = { ...removed, taskId };
			const made = await db.insert(taskComment).values(values).returning({ id: taskComment.id });
			return left(taskComment, eq(taskComment.id, idOf(made)));
		}
	],
	[
		'a removed post of the feed',
		HOUR,
		async () => left(feedPost, eq(feedPost.id, await addFeedPost(removed)))
	],
	[
		'a removed comment of the feed',
		HOUR,
		async () => {
			const values = { ...removed, feedPostId: await addFeedPost({ body: 'Still there' }) };
			const made = await db.insert(feedComment).values(values).returning({ id: feedComment.id });
			return left(feedComment, eq(feedComment.id, idOf(made)));
		}
	],
	[
		'a removed post of the blog',
		HOUR,
		async () => left(blogPost, eq(blogPost.id, await addBlogPost(START)))
	],
	[
		'a removed language of the blog',
		HOUR,
		async () => {
			const id = await addBlogPost();
			await db.insert(blogText).values({ blogPostId: id, language: 'fr', removedAt: START });
			return left(blogText, eq(blogText.blogPostId, id));
		}
	],
	[
		'an event taken off the calendar',
		HOUR,
		async () => {
			const made = await db
				.insert(calendarEvent)
				.values({ kind: 'meeting', day: '2026-07-01', zone: 'Europe/Paris', removedAt: START })
				.returning({ id: calendarEvent.id });
			return left(calendarEvent, eq(calendarEvent.id, idOf(made)));
		}
	],
	[
		'a photo that was changed',
		HOUR,
		async () => {
			const id = randomUUID();
			const file = Buffer.from('x');
			await db.insert(photo).values({ id, personId: nova, file, unusedSince: START });
			return left(photo, eq(photo.id, id));
		}
	],
	[
		'a closed request, with its messages',
		365 * DAY,
		async () => {
			const values = { topic: 'other', subject: 'Hello', authorId: nova, closedAt: START } as const;
			const id = idOf(await db.insert(request).values(values).returning({ id: request.id }));
			await db.insert(message).values({ requestId: id, fromTeam: false, body: 'Hello' });
			return left(message, eq(message.requestId, id));
		}
	],
	[
		'a session nobody used',
		30 * DAY,
		async () => {
			const tokenHash = randomUUID();
			await db.insert(session).values({ tokenHash, personId: nova, lastSeenAt: START });
			return left(session, eq(session.tokenHash, tokenHash));
		}
	],
	[
		'a browser nobody signed in with',
		365 * DAY,
		async () => {
			const browserHash = randomUUID();
			await db.insert(knownBrowser).values({ browserHash, personId: nova, lastUsedAt: START });
			return left(knownBrowser, eq(knownBrowser.browserHash, browserHash));
		}
	],
	[
		'a code, with the name that was typed',
		DAY,
		async () => {
			const ticketHash = randomUUID();
			const avatarKey = randomUUID();
			await db.insert(signInCode).values({ ...code, ticketHash, avatarKey, createdAt: START });
			return left(signInCode, eq(signInCode.ticketHash, ticketHash));
		}
	],
	['a block that ended', 365 * DAY, () => addBlock({ personId: nova, until: START })],
	['a block that someone ended', 365 * DAY, () => addBlock({ personId: nova, endedAt: START })],
	['a block that ended, without an account', 0, () => addBlock({ until: START })],
	['a block that someone ended, without an account', HOUR, () => addBlock({ endedAt: START })],
	[
		'the token of an agent that ended',
		0,
		async () => {
			const tokenHash = randomUUID();
			await db.insert(agentToken).values({ ...token, tokenHash, personId: nova, endsAt: START });
			return left(agentToken, eq(agentToken.tokenHash, tokenHash));
		}
	],
	[
		'the token of an agent that was stopped',
		HOUR,
		async () => {
			const tokenHash = randomUUID();
			const times = { endsAt: after(90 * DAY), stoppedAt: START };
			await db.insert(agentToken).values({ ...token, ...times, tokenHash, personId: nova });
			return left(agentToken, eq(agentToken.tokenHash, tokenHash));
		}
	],
	[
		'a pull request that is over',
		30 * DAY,
		async () => {
			const one = { project: 'Example/Example', number: 12 };
			await db.insert(pull).values({
				...one,
				...{ personId: nova, title: 'Faster doors', state: 'merged', endedAt: START },
				...{ draft: false, queued: false, conflict: false, checks: 'passed' },
				...{ head: 'a', additions: 1, deletions: 1, files: 1, first: false },
				...{ locked: false, lockedFor: '' }
			});
			return left(pull, and(eq(pull.project, one.project), eq(pull.number, one.number)));
		}
	],
	[
		'a crash report',
		// Six months, unless a founder chose another time.
		new Date('2026-12-15T12:00:00Z').getTime() - START.getTime(),
		async () => {
			const group = { signature: randomUUID(), firstAt: START, lastAt: START };
			const made = await db
				.insert(crash)
				.values({ ...group, kind: 'panic' })
				.returning({ id: crash.id });
			const digest = randomUUID();
			const from = { version: '0.9.17', system: 'Linux', card: 'A card', family: 'A family' };
			const report = { ...from, digest, text: 'x', createdAt: START };
			await db.insert(crashReport).values({ ...report, crashId: idOf(made) });
			return left(crashReport, eq(crashReport.digest, digest));
		}
	]
];

describe('what is over', () => {
	it.each(KINDS)('goes when nobody comes, and not before: %s', async (_what, lasts, add) => {
		const count = await add();
		await eraseOld(db, after(lasts - SECOND));
		expect(await count()).toBe(1);
		await eraseOld(db, after(lasts + SECOND));
		expect(await count()).toBe(0);
	});

	it('takes the addresses along that were in memory', async () => {
		const limit = new HourlyLimit(5);
		limit.take('192.0.2.1', START.getTime());
		limit.take('192.0.2.2', after(HOUR / 2).getTime());
		askedFrom.set('192.0.2.3', [{ code: 'x', at: START.getTime() }]);

		await eraseOld(db, after(HOUR + SECOND));
		expect(limit.size).toBe(1);
		expect(askedFrom.size).toBe(1);
		await eraseOld(db, after(DAY + SECOND));
		expect(limit.size).toBe(0);
		expect(askedFrom.size).toBe(0);
	});
});

it('leaves what nobody removed, closed or ended', async () => {
	const feedPostId = await addFeedPost({ body: 'Hello' });
	const blogPostId = await addBlogPost();
	const lasts = await addBlock({ personId: nova });
	const alone = await addBlock({});
	await eraseOld(db, after(5000 * DAY));
	expect(await db.$count(feedPost, eq(feedPost.id, feedPostId))).toBe(1);
	expect(await db.$count(blogPost, eq(blogPost.id, blogPostId))).toBe(1);
	expect(await lasts()).toBe(1);
	expect(await alone()).toBe(1);
});

it('goes on after one that fails, and says so', async () => {
	const first = await KINDS[0]?.[2]();
	const last = await KINDS.at(-1)?.[2]();
	const broken = vi.spyOn(db, 'delete').mockImplementationOnce(() => {
		throw new Error('The database is away');
	});
	const much = after(365 * DAY);
	await expect(eraseOld(db, much)).rejects.toThrow('Not everything was erased');
	expect(await first?.()).toBe(1);
	expect(await last?.()).toBe(0);
	broken.mockRestore();
	// The next round takes what was left.
	await eraseOld(db, much);
	expect(await first?.()).toBe(0);
});

it('has a round soon after the start, then every ten minutes, whatever happens', async () => {
	vi.useFakeTimers();
	const said = vi.spyOn(console, 'error').mockImplementation(() => {});
	const away = vi.fn(() => {
		throw new Error('The database is away');
	});
	startErasing({ delete: away, select: away } as unknown as Database);
	expect(away).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(60 * SECOND);
	expect(said).toHaveBeenCalledTimes(1);
	const once = away.mock.calls.length;
	expect(once).toBeGreaterThan(10);
	await vi.advanceTimersByTimeAsync(HOUR);
	expect(said).toHaveBeenCalledTimes(7);
	expect(away).toHaveBeenCalledTimes(7 * once);
	said.mockRestore();
	vi.useRealTimers();
});
