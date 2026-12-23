import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CRASH_KINDS, type CrashPlace } from '../../crashes.ts';
import { readActivity } from '../activity.ts';
import type { Database } from '../db/index.ts';
import { crash, crashDecision, person, post } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { receiveCrash } from './arrive.ts';
import { decideCrash, findProblem, readUndo, undoCrashDecision, type Decided } from './decide.ts';
import { EXAMPLE, mustRead, newReport, row } from './fixtures.ts';
import { readCrashes, readCrashesOf, type KindNames } from './groups.ts';

let db: Database;
let ada: { id: string };
let bob: { id: string };
let problem: number;
let idea: number;
const NOW = new Date('2026-12-01T12:00:00Z');
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const names = Object.fromEntries(CRASH_KINDS.map((kind) => [kind, `Said ${kind}`])) as KindNames;

beforeAll(async () => {
	db = await openForTests();
	const people = await db
		.insert(person)
		.values([
			{ username: 'ada.stone', role: 'developer' },
			{ username: 'bob.reed', role: 'manager' }
		])
		.returning({ id: person.id });
	const posts = await db
		.insert(post)
		.values([
			{ kind: 'problem', title: 'It stops', body: 'It stops.' },
			{ kind: 'idea', title: 'Stop it', body: 'A button.' }
		])
		.returning({ id: post.id });
	[ada, bob] = people as [{ id: string }, { id: string }];
	[problem, idea] = posts.map(({ id }) => id) as [number, number];
}, 60_000);

beforeEach(async () => {
	await db.delete(crash);
});

const send = async (text: string, now = NOW) =>
	(await receiveCrash(db, mustRead(text), now)).crashId;
const lost = (seconds: number, version = '0.9.15') =>
	newReport('GPU device lost', [], row('Session duration', `${String(seconds)} s`)).replace(
		'0.8.0',
		version
	);
const read = (place: Partial<CrashPlace> = {}, now = at(1)) =>
	readCrashes(db, ada.id, { text: '', version: '', rows: 20, ...place }, names, now);
const decide = (id: number, decided: Decided, by = ada, now = NOW) =>
	decideCrash(db, by, id, decided, now);

describe('the groups', () => {
	it('come with the most reports first, each with its counts', async () => {
		const other = await send(EXAMPLE);
		const most = await send(lost(1));
		await send(lost(2, '0.9.16'), at(1));
		const { rows, all, more } = await read();
		expect(rows).toMatchObject([
			{ id: most, kind: 'gpu-lost', reports: 2, versions: 2, firstAt: NOW, lastAt: at(1) },
			{ id: other, kind: 'exception', reports: 1, versions: 1, state: { is: 'open' } }
		]);
		expect(more).toBe(false);
		expect(all).toMatchObject({ reports: 3, groups: 2, fresh: 2 });
		expect(all.charts).toEqual({
			version: [
				{ name: '0.9.17', reports: 1 },
				{ name: '0.9.16', reports: 1 },
				{ name: '0.9.15', reports: 1 }
			],
			vendor: [
				{ name: 'NVIDIA', reports: 2 },
				{ name: 'AMD', reports: 1 }
			],
			system: [{ name: 'Windows 11', reports: 3 }]
		});
	});

	it('are found by a word of what they say, and by a version', async () => {
		const other = await send(EXAMPLE);
		const most = await send(lost(1));
		await send(lost(2, '0.9.16'));
		const ids = async (place: Partial<CrashPlace>) =>
			(await read(place)).rows.map(({ id, reports }) => [id, reports]);
		expect(await ids({ text: 'rtx said' })).toEqual([[most, 2]]);
		expect(await ids({ text: '0xc0000005' })).toEqual([[other, 1]]);
		expect(await ids({ text: '100%' })).toEqual([]);
		expect(await ids({ version: '0.9.16' })).toEqual([[most, 1]]);
		await decide(other, { what: 'named', text: 'Boats sink' });
		expect(await ids({ text: 'boats' })).toEqual([[other, 1]]);
		expect((await read({ version: '0.1.0' })).versions).toEqual([
			'0.9.17',
			'0.9.16',
			'0.9.15',
			'0.1.0'
		]);
	});

	it('are shown a few at a time, the one a link opened first', async () => {
		await send(lost(1));
		await send(lost(2));
		const other = await send(EXAMPLE);
		const few = await read({ rows: 1 });
		expect(few).toMatchObject({ more: true, open: undefined, rows: [{ kind: 'gpu-lost' }] });
		const opened = await read({ rows: 1, group: other });
		expect(opened.rows.map(({ id }) => id)[0]).toBe(other);
		expect(opened.rows).toHaveLength(2);
		// A group that is not there opens nothing.
		expect(await read({ group: 999_999 })).toMatchObject({ open: undefined });
	});

	it('say what their reports have in common, and show the newest', async () => {
		const state = (aa: string) =>
			`${lost(aa.length)}\n### Last state\n\n| Effects on (graphics switches) | shadows3,${aa},scale100 |`;
		const id = await send(state('aa-smaa'));
		expect((await read({ group: id })).open?.common.settings).toEqual([]);
		await send(state('aa-fxaa2'), at(1));
		await send(state('aa-taa-high'), at(2));
		const { open } = await read({ group: id }, at(3));
		expect(open).toMatchObject({
			keys: ['GPU device lost', 'NVIDIA RTX 40', 'loss not described', 'Windows'],
			whole: true,
			common: {
				settings: [{ name: 'shadows', percent: 100 }],
				cards: [{ name: 'NVIDIA RTX 40', percent: 100 }],
				drivers: [{ name: '581.57', percent: 100 }]
			}
		});
		expect(open?.newest.map((one) => one.at)).toEqual([at(2), at(1), NOW]);
		expect(open?.newest[0]).toMatchObject({ version: '0.9.15', card: 'NVIDIA GeForce RTX 4070' });
	});

	it('show where the program was', async () => {
		const { open } = await read({ group: await send(EXAMPLE) });
		const [report] = open?.newest ?? [];
		expect(report?.stack.split('\n')[0]).toBe('00 aurora_viewer+0x1b2c3d4');
		expect(report?.details).toContain('Screen: world');
		expect(report?.details).not.toMatch(/^\||aurora-crash|0x1b2c3d4/m);
	});
});

describe('a decision', () => {
	it('takes the place of the one before, and Undo brings it back', async () => {
		const id = await send(lost(1));
		await decide(id, { what: 'driver' });
		await decide(id, { what: 'fixed', text: '0.9.18' });
		const state = async () => (await read()).rows[0]?.state;
		expect(await state()).toEqual({ is: 'fixed', version: '0.9.18' });
		const undo = await readUndo(db, id, ada.id, at(1));
		expect(undo?.what).toBe('fixed');
		expect(await undoCrashDecision(db, ada, undo?.id ?? 0, at(1))).toBe('done');
		expect(await state()).toEqual({ is: 'driver' });
	});

	it('of one kind leaves the others', async () => {
		const id = await send(lost(1));
		await decide(id, { what: 'named', text: 'The card stops' });
		await decide(id, { what: 'linked', postId: problem });
		await decide(id, { what: 'driver' });
		expect((await read()).rows).toMatchObject([
			{
				title: 'The card stops',
				byAi: false,
				state: { is: 'driver' },
				linked: { id: problem, title: 'It stops', status: 'new' }
			}
		]);
		await decide(id, { what: 'linked', postId: null });
		expect((await read()).rows[0]?.linked).toBeUndefined();
	});

	it('is taken back within the hour, by who took it, while it is the newest', async () => {
		const id = await send(lost(1));
		await decide(id, { what: 'driver' });
		const undo = (await readUndo(db, id, ada.id, at(1)))?.id ?? 0;
		expect(await readUndo(db, id, bob.id, at(1))).toBeUndefined();
		expect(await undoCrashDecision(db, bob, undo, at(1))).toBe('late');
		expect(await readUndo(db, id, ada.id, at(61))).toBeUndefined();
		expect(await undoCrashDecision(db, ada, undo, at(61))).toBe('late');
		await decide(id, { what: 'open' }, bob);
		expect(await readUndo(db, id, ada.id, at(1))).toBeUndefined();
		expect(await undoCrashDecision(db, ada, undo, at(1))).toBe('late');
		expect(await undoCrashDecision(db, ada, 999_999)).toBe('late');
	});

	it('that changes nothing is not kept', async () => {
		const id = await send(lost(1));
		await decide(id, { what: 'open' });
		await decide(id, { what: 'linked', postId: null });
		expect(await db.$count(crashDecision)).toBe(0);
		await decide(id, { what: 'driver' });
		await decide(id, { what: 'driver' }, bob);
		expect(await db.$count(crashDecision)).toBe(1);
		expect(await decide(999_999, { what: 'driver' })).toBe(false);
	});

	it('is in the activity log, with those taken back, and without what the hub says', async () => {
		const id = await send(lost(1));
		await decide(id, { what: 'fixed', text: '0.9.15' }, ada, at(1));
		await send(lost(2), at(2));
		await decide(id, { what: 'named', text: 'The card stops' }, bob, at(3));
		await decide(id, { what: 'linked', postId: problem }, bob, at(4));
		const undo = await readUndo(db, id, bob.id, at(5));
		await undoCrashDecision(db, bob, undo?.id ?? 0, at(5));
		const log = await readActivity(db, 200);
		const rows = log.rows.filter(({ deed }) => deed.is === 'crash');
		const group = { id, title: 'The card stops' };
		expect(rows).toMatchObject([
			{ who: 'bob.reed', deed: { is: 'crash', what: 'linked', undone: true, crash: group } },
			{ who: 'bob.reed', deed: { is: 'crash', what: 'named', undone: false, crash: group } },
			{ who: 'ada.stone', deed: { is: 'crash', what: 'fixed', text: '0.9.15', crash: group } }
		]);
		expect(rows).toHaveLength(3);
	});
});

describe('the problem of the hub', () => {
	it('is found by its number or its address, and is no idea', async () => {
		expect(await findProblem(db, `#${String(problem)}`)).toBe(problem);
		expect(await findProblem(db, `https://hub.example/problems/${String(problem)}`)).toBe(problem);
		expect(await findProblem(db, String(idea))).toBeUndefined();
		expect(await findProblem(db, 'the one from yesterday')).toBeUndefined();
	});

	it('leads to its crashes, also when it was merged', async () => {
		const id = await send(lost(1));
		await decide(id, { what: 'linked', postId: problem });
		expect(await readCrashesOf(db, problem)).toMatchObject([{ id, reports: 1, kind: 'gpu-lost' }]);
		const [kept] = await db
			.insert(post)
			.values({ kind: 'problem', title: 'It stops too', body: 'Same.' })
			.returning({ id: post.id });
		const into = kept?.id ?? 0;
		await db.update(post).set({ hidden: 'merged', mergedInto: into }).where(eq(post.id, problem));
		expect(await readCrashesOf(db, into)).toMatchObject([{ id }]);
		expect((await read()).rows[0]?.linked).toMatchObject({ id: into });
		await db.update(post).set({ hidden: null, mergedInto: null }).where(eq(post.id, problem));
		expect(await readCrashesOf(db, into)).toEqual([]);
	});
});
