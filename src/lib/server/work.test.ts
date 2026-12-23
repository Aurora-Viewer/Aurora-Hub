import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Status } from '../board.ts';
import { UNDO_LASTS } from '../progress.ts';
import { rightsOf, type Role } from '../roles.ts';
import { readActivity } from './activity.ts';
import { readBell, readFresh } from './bell.ts';
import { readPost } from './board.ts';
import type { Database } from './db/index.ts';
import { change, crash, epic, person, post, postStep, setting, task, test } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { giveTo, highlight, readGiving, undoWork } from './giving.ts';
import { setPostHidden } from './hiding.ts';
import { setRole } from './members.ts';
import { mergePosts, undoDecision } from './moderation.ts';
import { collectData, deleteAccount } from './profile.ts';
import { moveTo, readSteps, startWork, takeBack } from './steps.ts';
import {
	readDone,
	readHolder,
	readMyWork,
	readPostWork,
	readTaking,
	readWorkers,
	readWorkRow,
	setTaking
} from './work.ts';

let db: Database;
let turn = 0;
let clock = 0;
/** Each thing happens a moment after the one before. */
const next = () => new Date((clock = Math.max(clock + 1000, Date.now())));
const TOO_LATE = UNDO_LASTS + 1000;

async function newPerson(role: Role) {
	const avatarKey = `b0000000-0000-4000-8000-${String(++turn).padStart(12, '0')}`;
	const username = `${role}${String(turn)}.test`;
	const [one] = await db
		.insert(person)
		.values({ username, role, avatarKey })
		.returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}
type Someone = Awaited<ReturnType<typeof newPerson>>;

async function newPost(status: Status = 'planned', title = 'Slow doors') {
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title, body: 'x', status, authorId: author.id })
		.returning({ id: post.id });
	return made?.id ?? 0;
}

let author: Someone;
let dev: Someone;
let other: Someone;
let manager: Someone;
let moderator: Someone;
let id: number;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(post);
	await db.delete(task);
	await db.delete(epic);
	await db.delete(crash);
	await db.delete(test);
	await db.delete(change);
	await db.delete(setting).where(eq(setting.name, 'take-work'));
	await db.update(person).set({ role: 'resident' });
	author = await newPerson('resident');
	dev = await newPerson('developer');
	other = await newPerson('developer');
	manager = await newPerson('manager');
	moderator = await newPerson('moderator');
	id = await newPost();
});

const holderOf = async (about = id) => (await readHolder(db, about))?.username;
/** From who holds it now to someone else. */
const give = async (by: Someone, to: Someone | undefined, about = id, now = next()) =>
	giveTo(db, by, about, { from: (await readHolder(db, about))?.id, to: to?.id }, now);
const mark = (by: Someone, why?: string, about = id, wanted = true) =>
	highlight(db, by, about, wanted, why, next());
const highlightOf = async (about = id) =>
	(await readPostWork(db, about, manager, next())).highlight;
const move = async (to: Status, more = {}, about = id) => {
	const [found] = await db.select({ from: post.status }).from(post).where(eq(post.id, about));
	const from = found?.from ?? 'new';
	const done = await moveTo(db, 'problems', about, manager, { from, to, ...more }, next());
	return 'step' in done ? done.step : 0;
};
const statusOf = async (about = id) => {
	const row = await readWorkRow(db, about);
	return row?.kind === 'task' ? undefined : row?.status;
};
const undo = async (by: Someone, about = id, now = next()) => {
	const done = await readDone(db, about, by.id, now);
	return done ? undoWork(db, by, done.id, now) : false;
};
const news = async (who: Someone, about = id) =>
	(await readBell(db, who.id)).find((row) => row.id === about)?.news ?? [];

describe('giving work', () => {
	it('is for who may, to who works, one person at a time', async () => {
		for (const by of [author, moderator, dev]) expect(await give(by, other)).toBe('not-theirs');
		expect(await give(manager, author)).toBe('changed');
		expect(await give(manager, moderator)).toBe('changed');
		expect(await holderOf()).toBeUndefined();

		expect(await give(manager, dev)).toBe('done');
		expect(await holderOf()).toBe(dev.username);
		expect(await give(manager, other)).toBe('done');
		expect(await holderOf()).toBe(other.username);
		// A developer takes nothing from someone else.
		await setTaking(db, manager, true);
		expect(await give(dev, dev)).toBe('not-theirs');
		expect(await give(dev, undefined)).toBe('not-theirs');
		expect(await give(manager, undefined)).toBe('done');
		expect(await holderOf()).toBeUndefined();
	});

	it('says how much each one holds, whoever asks first', async () => {
		await give(manager, dev);
		await give(manager, dev, await newPost('new'));
		await give(manager, other, await newPost('review'));
		expect(await readWorkers(db, manager.id)).toEqual([
			{ id: manager.id, username: manager.username, me: true, holds: 0 },
			{ id: dev.id, username: dev.username, me: false, holds: 2 },
			{ id: other.id, username: other.username, me: false, holds: 1 }
		]);
	});

	it('is not for who saw something else', async () => {
		await give(manager, dev);
		const late = { from: undefined, to: other.id };
		expect(await giveTo(db, manager, id, late, next())).toBe('changed');
		await setTaking(db, manager, true);
		expect(await giveTo(db, other, id, late, next())).toBe('changed');
		expect(await holderOf()).toBe(dev.username);
	});

	it('is for a post that everyone sees and that is not done', async () => {
		for (const status of ['fixed', 'released', 'declined'] as const) {
			expect(await give(manager, dev, await newPost(status))).toBe('changed');
		}
		await setPostHidden(db, moderator, 'problems', id, true);
		expect(await give(manager, dev)).toBe('gone');
		expect(await give(manager, dev, 999_999)).toBe('gone');
	});

	it('reads a form, whatever is sent', () => {
		const form = (from: string, to: string) => {
			const read = new FormData();
			read.set('from', from);
			read.set('to', to);
			return readGiving(read, dev.id);
		};
		expect(form('', 'me')).toEqual({ from: undefined, to: dev.id });
		expect(form(other.id, '')).toEqual({ from: other.id, to: undefined });
		expect(form('x', "' or 1=1")).toEqual({ from: undefined, to: undefined });
	});
});

describe('“I’ll take it”', () => {
	it('is for developers only while the switch is on, and always for who gives work', async () => {
		expect(await readTaking(db)).toBe(false);
		expect(await readPostWork(db, id, dev)).toMatchObject({ mayTake: false, workers: undefined });
		expect(await give(dev, dev)).toBe('not-theirs');

		await setTaking(db, manager, true);
		expect(await readPostWork(db, id, dev)).toMatchObject({ mayTake: true, mine: false });
		expect(await give(dev, dev)).toBe('done');
		expect(await readPostWork(db, id, dev)).toMatchObject({ mine: true });

		await setTaking(db, manager, false);
		// It stays theirs, and "Let go" is always there.
		expect(await holderOf()).toBe(dev.username);
		expect(await give(dev, undefined)).toBe('done');
		expect(await give(dev, dev)).toBe('not-theirs');
		expect(await give(manager, manager)).toBe('done');
	});

	it('is never for who does not work on posts', async () => {
		await setTaking(db, manager, true);
		for (const by of [author, moderator]) expect(await give(by, by)).toBe('not-theirs');
	});

	it('writes the switch down each time it is flipped', async () => {
		await setTaking(db, manager, true, next());
		await setTaking(db, manager, true, next());
		await setTaking(db, manager, false, next());
		const { rows } = await readActivity(db, 10);
		expect(rows.map(({ who, deed }) => [who, deed])).toEqual([
			[manager.username, { is: 'take-work', on: false }],
			[manager.username, { is: 'take-work', on: true }]
		]);
	});
});

describe('the status of a post that someone holds', () => {
	it('goes one step further, and stays when they let it go', async () => {
		await give(manager, dev);
		expect(await statusOf()).toBe('working');
		await give(manager, undefined);
		expect(await statusOf()).toBe('working');

		const fresh = await newPost('new');
		await give(manager, dev, fresh);
		expect(await statusOf(fresh)).toBe('review');
	});

	it('is the one someone chose by hand after that', async () => {
		await give(manager, dev);
		await move('planned');
		await give(manager, other);
		expect(await statusOf()).toBe('working');
		await move('planned');
		expect(await statusOf()).toBe('planned');
		expect(await holderOf()).toBe(other.username);
	});

	it('is “Being fixed” at once when the team says yes to what someone looks into', async () => {
		const fresh = await newPost('new');
		await give(manager, dev, fresh);
		const given = { project: 'Example/viewer' };
		await startWork(db, 'problems', fresh, manager, given, next());
		expect(await statusOf(fresh)).toBe('working');
		await startWork(db, 'problems', id, manager, given, next());
		expect(await statusOf()).toBe('planned');
	});
});

describe('Undo', () => {
	it('gives back who had it, and the status', async () => {
		await give(manager, dev);
		expect(await undo(manager)).toBe(true);
		expect(await holderOf()).toBeUndefined();
		expect(await statusOf()).toBe('new');
		expect(await readSteps(db, id)).toEqual([]);

		await give(manager, dev);
		await give(manager, other);
		expect(await undo(manager)).toBe(true);
		expect(await holderOf()).toBe(dev.username);
		await give(manager, undefined);
		expect(await undo(manager)).toBe(true);
		expect(await holderOf()).toBe(dev.username);
	});

	it('leaves the status alone when something else happened since', async () => {
		await move('planned');
		await give(manager, dev);
		await move('review');
		expect(await undo(manager)).toBe(true);
		expect(await statusOf()).toBe('review');
	});

	it('is for whoever did it, for an hour, and for the last thing only', async () => {
		await give(manager, dev);
		const done = await readDone(db, id, manager.id, next());
		expect(done).toMatchObject({ what: 'assigned', username: dev.username });
		expect(await undo(dev)).toBe(false);
		expect(await undoWork(db, dev, done?.id ?? 0, next())).toBe(false);
		expect(await undoWork(db, manager, done?.id ?? 0, new Date(clock + TOO_LATE))).toBe(false);
		await give(dev, undefined);
		expect(await undoWork(db, manager, done?.id ?? 0, next())).toBe(false);
		expect(await undo(dev)).toBe(true);
		expect(await undo(manager)).toBe(true);
		expect(await undoWork(db, manager, done?.id ?? 0, next())).toBe(false);
	});
});

describe('a highlight', () => {
	it('is for who gives work, with a reason or without one', async () => {
		for (const by of [author, moderator, dev]) expect(await mark(by)).toBe('not-theirs');
		expect(await mark(manager)).toBe('done');
		expect(await highlightOf()).toEqual({ why: null });
		expect(await mark(manager, 'It stops people from logging in.')).toBe('done');
		expect(await highlightOf()).toEqual({ why: 'It stops people from logging in.' });
		expect(await undo(manager)).toBe(true);
		expect(await highlightOf()).toEqual({ why: null });
		expect(await mark(manager, undefined, id, false)).toBe('done');
		expect(await highlightOf()).toBeUndefined();
	});

	it('ends by itself, and an Undo of what ended it brings it back', async () => {
		await mark(manager, 'Now');
		for (const end of [
			{ to: 'fixed' as const },
			{ to: 'released' as const, releasedIn: '0.9.17' },
			{ to: 'declined' as const, why: 'No.' }
		]) {
			const step = await move(end.to, end);
			expect(await highlightOf()).toBeUndefined();
			await takeBack(db, 'problems', id, step, manager.id, next());
			expect(await highlightOf()).toEqual({ why: 'Now' });
		}
		// Someone opens it again later: that is another story.
		await move('fixed');
		await move('working');
		expect(await highlightOf()).toBeUndefined();
	});

	it('is nothing that residents get', async () => {
		await give(manager, dev);
		await mark(manager, 'A secret reason');
		const page = await readPost(db, 'problems', id, author.id);
		expect(JSON.stringify([page, await readSteps(db, id, author.id)])).not.toMatch(
			/secret|highlight|manager/
		);
		expect(await readHolder(db, id)).toEqual({ id: dev.id, username: dev.username });
		expect(JSON.stringify(await readBell(db, author.id))).not.toMatch(/secret|assigned/);
	});
});

describe('what ends a hold', () => {
	beforeEach(async () => {
		await give(manager, dev);
	});

	it('is that the team says no, unless it takes that back', async () => {
		const step = await move('declined', { why: 'No.' });
		expect(await holderOf()).toBeUndefined();
		await takeBack(db, 'problems', id, step, manager.id, next());
		expect(await holderOf()).toBe(dev.username);
		await move('declined', { why: 'No.' });
		await move('review');
		expect(await holderOf()).toBeUndefined();
	});

	it('is that the post is hidden', async () => {
		await setPostHidden(db, moderator, 'problems', id, true, next());
		expect(await holderOf()).toBeUndefined();
		await setPostHidden(db, moderator, 'problems', id, false, next());
		expect(await holderOf()).toBe(dev.username);
		await setPostHidden(db, moderator, 'problems', id, true, next());
		clock += TOO_LATE;
		await setPostHidden(db, moderator, 'problems', id, false, next());
		expect(await holderOf()).toBeUndefined();
	});

	it('is not that the post is fixed: it is theirs again when it was not', async () => {
		await move('fixed');
		expect(await holderOf()).toBeUndefined();
		await move('working');
		expect(await holderOf()).toBe(dev.username);
	});

	it('is that they leave the team, for good after an hour', async () => {
		await setRole(db, manager, dev.id, 'moderator', next());
		expect(await holderOf()).toBeUndefined();
		// The wrong person: the founder takes it back.
		await setRole(db, manager, dev.id, 'developer', next());
		expect(await holderOf()).toBe(dev.username);
		await setRole(db, manager, dev.id, 'resident', next());
		clock += TOO_LATE;
		await setRole(db, manager, dev.id, 'developer', next());
		expect(await holderOf()).toBeUndefined();
		// What they are given from then on is theirs.
		expect(await give(manager, dev)).toBe('done');
		expect(await holderOf()).toBe(dev.username);
	});

	it('is not that they get another role that works', async () => {
		await setRole(db, manager, dev.id, 'manager', next());
		expect(await holderOf()).toBe(dev.username);
	});

	it('is that their account is deleted', async () => {
		await mark(dev);
		await deleteAccount(db, dev.id);
		expect(await holderOf()).toBeUndefined();
		const { rows } = await readActivity(db, 10);
		expect(rows.find(({ deed }) => deed.is === 'assigned')?.deed).toMatchObject({ username: null });
	});
});

describe('a post that is merged into another one', () => {
	const merge = (goes: number, stays: number) => mergePosts(db, manager, goes, stays, next());

	it('brings its holder and its highlight, and Undo gives them back', async () => {
		await give(manager, dev);
		await mark(manager, 'Now');
		const stays = await newPost();
		const done = await merge(id, stays);
		expect(await holderOf()).toBeUndefined();
		expect(await holderOf(stays)).toBe(dev.username);
		expect(await highlightOf(stays)).toEqual({ why: 'Now' });
		// Told as what happened, once, and nobody can undo half of a merge.
		expect(await news(dev, stays)).toEqual([
			{ what: 'highlighted', why: 'Now' },
			{ what: 'merged', title: 'Slow doors' }
		]);
		expect(await readDone(db, stays, manager.id, next())).toBeUndefined();
		const { rows } = await readActivity(db, 20);
		expect(rows.filter(({ deed }) => deed.is === 'assigned')).toHaveLength(1);

		await undoDecision(db, manager, done?.id ?? 0, next());
		expect(await holderOf()).toBe(dev.username);
		expect(await highlightOf()).toEqual({ why: 'Now' });
		expect(await holderOf(stays)).toBeUndefined();
		expect(await highlightOf(stays)).toBeUndefined();
	});

	it('leaves the holder of the one that stays', async () => {
		await give(manager, dev);
		const stays = await newPost();
		await give(manager, other, stays);
		const done = await merge(id, stays);
		expect(await holderOf(stays)).toBe(other.username);
		await undoDecision(db, manager, done?.id ?? 0, next());
		expect(await holderOf()).toBe(dev.username);
		expect(await holderOf(stays)).toBe(other.username);
	});
});

describe('“My work”', () => {
	const ids = (rows: { id: number }[] | undefined) => rows?.map((row) => row.id);

	it('has what they hold, the most important first, then the others', async () => {
		const [second, theirs, free] = [await newPost(), await newPost(), await newPost()];
		await newPost('new');
		await newPost('fixed');
		await give(manager, dev);
		await give(manager, dev, second);
		await give(manager, other, theirs);
		await mark(manager, 'Now', second);

		const mine = await readMyWork(db, dev, 20);
		expect(ids(mine.mine)).toEqual([second, id]);
		expect(mine.mine?.[0]).toMatchObject({ highlight: { why: 'Now' }, status: 'working' });
		expect(ids(mine.team)).toEqual([theirs]);
		expect(mine.free).toBeUndefined();

		const given = await readMyWork(db, manager, 20);
		expect(given.mine).toEqual([]);
		expect(ids(given.team)).toEqual([second, id, theirs]);
		expect(given.free).toMatchObject({ rows: [{ id: free }], more: false });
		await setTaking(db, manager, true);
		expect(ids((await readMyWork(db, dev, 20)).free?.rows)).toEqual([free]);
	});

	it('has no list of their own for who only gives work', async () => {
		const giver = { ...moderator, rights: rightsOf('manager') };
		await newPost();
		expect(await readMyWork(db, giver, 1)).toMatchObject({
			mine: undefined,
			free: { more: true }
		});
	});
});

describe('the bell', () => {
	it('tells who holds it, and forgets what was taken back', async () => {
		await give(manager, dev);
		await mark(manager, 'It stops people from logging in.');
		expect(await news(dev)).toEqual([
			{ what: 'assigned' },
			{ what: 'highlighted', why: 'It stops people from logging in.' }
		]);
		expect(await news(manager)).toEqual([]);
		expect(await news(other)).toEqual([]);
		await undo(manager);
		expect(await news(dev)).toEqual([{ what: 'assigned' }]);
		await undo(manager);
		expect(await news(dev)).toEqual([]);
	});

	it('says nothing about what they did themselves', async () => {
		await mark(manager, 'Now');
		await give(manager, manager);
		expect(await news(manager)).toEqual([]);
		await give(manager, undefined);
		await setTaking(db, manager, true);
		// They saw that it matters when they took it.
		await give(dev, dev);
		expect(await news(dev)).toEqual([]);
		await mark(manager, 'Even more now');
		expect(await news(dev)).toEqual([{ what: 'highlighted', why: 'Even more now' }]);
	});

	it('says it in local chat too', async () => {
		const before = next();
		await give(manager, dev);
		expect(await readFresh(db, dev.id, before, next())).toMatchObject([
			{ id, news: [{ what: 'assigned' }] }
		]);
	});
});

it('keeps who did what, with what was taken back', async () => {
	await setTaking(db, manager, true, next());
	await give(manager, dev);
	await give(dev, undefined);
	await give(dev, dev);
	await undo(dev);
	await mark(manager);
	await mark(manager, undefined, id, false);
	const { rows } = await readActivity(db, 20);
	const said = rows.flatMap(({ who, deed }) =>
		'undone' in deed ? [[who, deed.is, deed.undone]] : []
	);
	expect(said).toEqual([
		[manager.username, 'unhighlighted', false],
		[manager.username, 'highlighted', false],
		[dev.username, 'taken', true],
		[dev.username, 'let-go', false],
		[manager.username, 'assigned', false]
	]);
	expect(await db.$count(postStep, eq(postStep.postId, id))).toBe(1);
	const theirs = await collectData(db, dev.id, 'https://hub.example');
	expect(theirs?.work.map(({ title, what }) => [title, what])).toEqual([
		['Slow doors', 'assigned'],
		['Slow doors', 'let-go']
	]);
	expect(JSON.stringify(theirs)).not.toMatch(manager.username);
});
