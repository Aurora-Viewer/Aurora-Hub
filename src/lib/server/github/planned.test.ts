import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Subject } from '../../github.ts';
import { UNDO_LASTS } from '../../progress.ts';
import { rightsOf, type Role } from '../../roles.ts';
import type { Column } from '../../tasks.ts';
import { readActivity } from '../activity.ts';
import type { Database } from '../db/index.ts';
import { epic, githubAccount, issue, label, person, post, task } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import {
	addEpic,
	closeEpic,
	editEpic,
	readEpic,
	reopenEpic,
	setEpic,
	setEpicLabel
} from '../epics.ts';
import { setFreeze } from '../freeze.ts';
import { giveTo } from '../giving.ts';
import { startWork } from '../steps.ts';
import {
	addTask,
	linkTask,
	moveTask,
	putTaskBack,
	readTask,
	readTaskRows,
	removeTask,
	setTaskLabel,
	undoMove
} from '../tasks.ts';
import { SiteAway, type Asked } from '../way-out.ts';
import { readHolder } from '../work.ts';
import { linkAccount } from './account.ts';
import { findPlace, keepApp, readConnection, type Means } from './connection.ts';
import { followGitHub } from './follow.ts';
import { isIts, leaveIssue } from './issues.ts';
import { createIssue, linkIssue, readOnGitHub } from './link.ts';
import { pretendAccounts, pretendGitHub, pretendIssues } from './pretend.ts';
import { tellGitHub } from './tell.ts';

// The issue of a task, and the one of an epic. Those of the posts: issues.test.ts and follow.test.ts.

let db: Database;
interface Someone {
	id: string;
	username: string;
	role: Role;
	rights: ReturnType<typeof rightsOf>;
}
const people = {} as Record<'founder' | 'manager' | 'iris' | 'milo', Someone>;
/** A task and an epic of their own for each test. */
let id: number;
let epicId: number;

const project = 'Aurora-Viewer/Made-Up';
const asked: string[] = [];
let instead: ((asked: Asked) => ReturnType<typeof pretendGitHub> | undefined) | undefined;
const means: Means = {
	key: randomBytes(32),
	site: 'https://hub.example',
	isTest: true,
	out: (host, one) => {
		asked.push(`${one.method} ${one.path}`);
		return instead?.(one) ?? pretendGitHub(host, one);
	}
};
const tell = (again = false) => tellGitHub(db, means, again);
const follow = () => followGitHub(db, means);
const onHub = async (about: Subject) => (await db.select().from(issue).where(isIts(about))).at(0);
const onGitHub = async (about: Subject) => pretendIssues.get((await onHub(about))?.number ?? 0)!;
const create = (about: Exclude<Subject, number> = { task: id }, who = people.manager, now?: Date) =>
	createIssue(db, who, about, false, now);
const link = (number: number, about: Exclude<Subject, number> = { task: id }, who = people.iris) =>
	linkIssue(db, means, who, about, `#${String(number)}`);
const line = async (about: Exclude<Subject, number> = { task: id }, who = people.manager) =>
	readOnGitHub(db, about, who, true);
const column = async () => (await readTask(db, id, people.iris))!.column;
const move = async (to: Column) =>
	expect(await moveTask(db, people.iris, id, { from: await column(), to })).toBe('done');
const labelled = async (name: string) =>
	(await db.select().from(label).where(eq(label.name, name)))[0]!.id;
/** An issue that someone wrote on GitHub. */
let next = 7000;
const thereAlready = (state = 'open') => {
	pretendIssues.set(++next, {
		number: next,
		title: 'Written there',
		body: '',
		state,
		comments: []
	});
	return next;
};

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	vi.spyOn(console, 'error').mockImplementation(() => {});
	db = await openForTests();
	const roles = { founder: 'founder', manager: 'manager', iris: 'developer', milo: 'developer' };
	for (const [name, role] of Object.entries(roles) as [keyof typeof people, Role][]) {
		const username = `${name}.test`;
		const [one] = await db.insert(person).values({ username, role }).returning({ id: person.id });
		people[name] = { id: one!.id, username, role, rights: rightsOf(role) };
	}
	await keepApp(db, means, 'word');
	const connection = (await readConnection(db, means))!;
	await findPlace(db, connection, people.founder);
	for (const who of [people.iris, people.milo]) {
		const code = who.username.replace('.test', '.codes');
		await linkAccount(db, means, connection.keys, who.id, { code, verifier: 'made up' });
	}
}, 60_000);

beforeEach(async () => {
	instead = undefined;
	await setFreeze(db, people.founder, undefined);
	await db.delete(epic);
	await db.delete(task);
	await db.delete(post);
	id = await addTask(db, people.iris, 'Draw the clouds');
	await db.update(task).set({ body: 'Like **@nova** said.' }).where(eq(task.id, id));
	epicId = (await addEpic(db, people.manager, 'Clouds and weather'))!;
	asked.length = 0;
});

describe('the issue of a task', () => {
	it('is made when the manager says so, with what the task says', async () => {
		expect(await line()).toEqual({
			issue: undefined,
			mayStart: true,
			mayLink: true,
			frozen: false
		});
		expect(await create()).toBe('done');
		await tell();
		const made = await onGitHub({ task: id });
		expect(made).toMatchObject({ title: 'Draw the clouds', type: 'Task', state: 'open' });
		expect(made.body).toBe(
			[
				'Like **@&#8203;nova** said.',
				'---',
				`From Aurora Hub: https://hub.example/tasks/${String(id)}`,
				'That page is for the team.'
			].join('\n\n')
		);
		expect(await line()).toMatchObject({
			issue: { number: made.number, is: 'open', made: true, undoable: true },
			mayStart: false,
			mayLink: false
		});
		// It stays where it was on the board.
		expect(await column()).toBe('backlog');
		const [found] = await readTaskRows(db, eq(task.id, id));
		expect(found?.row.issue).toMatchObject({ number: made.number });
	});

	it('says which post it is for, by its issue when it has one', async () => {
		const [idea] = await db
			.insert(post)
			.values({ kind: 'idea', title: 'Clouds', body: 'x' })
			.returning({ id: post.id });
		await linkTask(db, id, { from: undefined, to: idea!.id });
		await create();
		await tell();
		expect((await onGitHub({ task: id })).body).toContain(
			`For https://hub.example/ideas/${String(idea!.id)}\n`
		);

		const other = await addTask(db, people.iris, 'And the rain', { postId: idea!.id });
		await startWork(db, 'ideas', idea!.id, people.founder, { project });
		await create({ task: other });
		await tell();
		const number = (await onHub(idea!.id))!.number;
		expect((await onGitHub({ task: other })).body).toContain(`For #${String(number)}\n`);
	});

	it('is a bug or a feature when its labels say so', async () => {
		await setTaskLabel(db, people.iris, id, await labelled('fix'), true);
		await setTaskLabel(db, people.iris, id, await labelled('render'), true);
		await create();
		await tell();
		expect(await onGitHub({ task: id })).toMatchObject({ type: 'Bug' });
		expect((await onHub({ task: id }))!.labels).toEqual(['fix', 'render']);
	});

	it('is made by the manager and the founders, for a task that is not over, once', async () => {
		expect(await line(undefined, people.iris)).toMatchObject({ mayStart: false, mayLink: true });
		expect(await create({ task: id }, people.iris)).toBe('not-theirs');
		expect(await create({ task: 999_999 })).toBe('gone');
		expect(await create()).toBe('done');
		expect(await create()).toBe('changed');
		const other = await addTask(db, people.iris, 'Over');
		await moveTask(db, people.iris, other, { from: 'backlog', to: 'done' });
		expect(await create({ task: other })).toBe('changed');
	});

	it('is closed when the task is done or cancelled, and opened again with it', async () => {
		await create();
		await tell();
		await move('done');
		await tell();
		const made = await onGitHub({ task: id });
		expect(made).toMatchObject({ state: 'closed', state_reason: 'completed', comments: [] });
		// GitHub says it is closed, and the hub knows why.
		await follow();
		expect(await column()).toBe('done');
		await move('doing');
		await tell();
		expect(made).toMatchObject({ state: 'open' });
		await move('cancelled');
		await tell();
		expect(made).toMatchObject({ state: 'closed', state_reason: 'not_planned' });
		await follow();
		expect(await column()).toBe('cancelled');
	});

	it('goes along when a move is taken back', async () => {
		await create();
		await tell();
		await move('done');
		const { done } = (await readTask(db, id, people.iris))!;
		await tell();
		if (!done || !('step' in done)) throw new Error('Nothing to take back');
		expect(await undoMove(db, people.iris, id, done.step)).toBe(true);
		await tell();
		expect(await onGitHub({ task: id })).toMatchObject({ state: 'open' });
		expect(await column()).toBe('backlog');
	});

	it('is closed with a task that is removed, and comes back with it', async () => {
		await create();
		await tell();
		const made = await onGitHub({ task: id });
		await removeTask(db, people.iris, id);
		await tell();
		expect(made).toMatchObject({ state: 'closed', state_reason: 'not_planned' });
		await putTaskBack(db, people.iris, id);
		await tell();
		expect(made).toMatchObject({ state: 'open' });
	});

	it('can be taken back for an hour, by who asked for it', async () => {
		await create();
		await tell();
		const made = await onGitHub({ task: id });
		expect(await leaveIssue(db, { task: id }, people.founder)).toBe(false);
		const later = new Date(Date.now() + UNDO_LASTS + 1000);
		expect(await leaveIssue(db, { task: id }, people.manager, later)).toBe(false);
		expect(await leaveIssue(db, { task: id }, people.manager)).toBe(true);
		await tell();
		expect(made).toMatchObject({ state: 'closed', state_reason: 'not_planned' });
		// The task goes on alone, and its issue follows nothing any more.
		await follow();
		expect(await column()).toBe('backlog');
		await move('doing');
		await tell();
		expect(made).toMatchObject({ state: 'closed' });
		// Asked for again, it is the same one.
		expect(await create()).toBe('done');
		await tell();
		expect(made).toMatchObject({ state: 'open' });
		expect(await onGitHub({ task: id })).toBe(made);
	});

	it('waits for the end of a freeze, but for a founder', async () => {
		await setFreeze(db, people.founder, { until: new Date(Date.now() + 86_400_000) });
		expect(await line()).toMatchObject({ frozen: true, mayStart: true });
		expect(await create()).toEqual({ status: 409, why: 'frozen' });
		expect(await createIssue(db, people.manager, { task: id }, true)).toMatchObject({
			why: 'frozen'
		});
		expect(await createIssue(db, people.founder, { task: id }, true)).toBe('done');
		expect((await onHub({ task: id }))!.anyway).toBe(true);
		const [newest] = (await readActivity(db, 1)).rows;
		expect(newest).toMatchObject({ who: 'founder.test', deed: { is: 'issue' } });

		const fix = await addTask(db, people.iris, 'Repair the clouds');
		expect(await setTaskLabel(db, people.iris, fix, await labelled('fix'), true)).toBe('frozen');
		expect(await setTaskLabel(db, people.founder, fix, await labelled('fix'), true)).toBe('done');
		expect(await create({ task: fix })).toBe('done');
	});

	it('is told later when GitHub does not answer', async () => {
		instead = () => {
			throw new SiteAway('away');
		};
		await create();
		await expect(tell()).rejects.toThrow('away');
		expect((await line())?.issue).toMatchObject({ number: null, is: 'waiting' });
		instead = undefined;
		await tell();
		expect((await line())?.issue).toMatchObject({ is: 'open' });
	});
});

describe('an issue that a task is linked to', () => {
	it('is one that is open, and that nothing else has', async () => {
		const number = thereAlready();
		expect(await link(thereAlready('closed'))).toEqual({ status: 400, why: 'issue' });
		expect(await linkIssue(db, means, people.iris, { task: id }, 'soon')).toMatchObject({
			why: 'issue'
		});
		expect(await link(number)).toBe('done');
		expect((await line())?.issue).toMatchObject({ number, made: false, undoable: false });
		const other = await addTask(db, people.iris, 'The same');
		expect(await link(number, { task: other })).toEqual({
			status: 409,
			why: 'taken',
			by: { task: id }
		});
		// A task that is removed does not keep it.
		await removeTask(db, people.iris, id);
		expect(await link(number, { task: other })).toBe('done');
	});

	it('is closed and opened with the task, but not when the task is only removed', async () => {
		const number = thereAlready();
		await link(number);
		await move('done');
		await tell();
		expect(pretendIssues.get(number)).toMatchObject({ state: 'closed' });
		await move('todo');
		await tell();
		expect(pretendIssues.get(number)).toMatchObject({ state: 'open' });
		await removeTask(db, people.iris, id);
		await tell();
		expect(pretendIssues.get(number)).toMatchObject({ state: 'open' });
	});

	it('is only untied', async () => {
		const number = thereAlready();
		await link(number);
		await tell();
		asked.length = 0;
		expect(await leaveIssue(db, { task: id }, people.iris)).toBe(true);
		await tell();
		expect(asked).toEqual([]);
		expect((await line())?.issue).toBeUndefined();
	});

	it('gives its labels and its name to the task', async () => {
		const number = thereAlready();
		const [login] = [...pretendAccounts].find(([, name]) => name === 'milo-codes')!;
		Object.assign(pretendIssues.get(number)!, {
			labels: ['render'],
			assignees: [{ id: login, login: 'milo-codes' }]
		});
		await link(number);
		await follow();
		expect((await readHolder(db, { task: id }))?.username).toBe('milo.test');
		expect((await readTask(db, id, people.iris))!.labels).toEqual(['render']);
		// Being given one does not start it.
		expect(await column()).toBe('backlog');
	});
});

describe('the work on the issue of a task', () => {
	const pull = (reviewDecision: string | null = null) => ({
		state: 'OPEN',
		reviewDecision,
		mergedAt: null,
		mergeCommit: null
	});
	beforeEach(async () => {
		await create();
		await tell();
	});

	it('starts the task, then asks for a look at it on the grid', async () => {
		const made = await onGitHub({ task: id });
		await follow();
		expect(await column()).toBe('backlog');
		made.pulls = [pull()];
		await follow();
		expect(await column()).toBe('doing');
		Object.assign(made, { state: 'closed', state_reason: 'completed' });
		await follow();
		expect(await column()).toBe('check');
		// A person says that it is done, and GitHub knows it already.
		asked.length = 0;
		await move('done');
		await tell();
		expect(asked).toEqual([]);
		const { history } = (await readTask(db, id, people.iris))!;
		expect(history.filter(({ by }) => by === 'GitHub')).toHaveLength(2);
	});

	it('takes the task back when it is opened again', async () => {
		const made = await onGitHub({ task: id });
		Object.assign(made, { state: 'closed', state_reason: 'completed' });
		await follow();
		expect(await column()).toBe('check');
		Object.assign(made, { state: 'open' });
		await follow();
		expect(await column()).toBe('todo');
	});

	it('cancels the task when it is closed without being done', async () => {
		Object.assign(await onGitHub({ task: id }), { state: 'closed', state_reason: 'not_planned' });
		await follow();
		expect(await column()).toBe('cancelled');
	});

	it('leaves what the team did by hand', async () => {
		await move('doing');
		await move('todo');
		await follow();
		expect(await column()).toBe('todo');
	});

	it('has the name of who holds the task', async () => {
		const names = async () =>
			((await onGitHub({ task: id })).assignees ?? []).map(({ login }) => login);
		await giveTo(db, people.manager, { task: id }, { from: undefined, to: people.iris.id });
		await tell();
		expect(await names()).toEqual(['iris-codes']);
		const made = await onGitHub({ task: id });
		const [there, login] = [...pretendAccounts].find(([, name]) => name === 'milo-codes')!;
		made.assignees = [{ id: there, login }];
		await follow();
		expect((await readHolder(db, { task: id }))?.username).toBe('milo.test');
	});
});

describe('the issue of an epic', () => {
	it('is made by who manages epics', async () => {
		await editEpic(db, people.manager, epicId, {
			title: 'Clouds and weather',
			goal: 'Skies that **move**.',
			owner: people.iris.id,
			release: '1.0',
			version: (await readEpic(db, epicId))!.version
		});
		expect(await line({ epic: epicId }, people.iris)).toMatchObject({
			mayStart: false,
			mayLink: false
		});
		expect(await create({ epic: epicId }, people.iris)).toBe('not-theirs');
		expect(await create({ epic: epicId })).toBe('done');
		await tell();
		const made = await onGitHub({ epic: epicId });
		expect(made).toMatchObject({ title: 'Clouds and weather', type: 'Epic' });
		expect(made.body).toContain('Skies that **move**.\n\nFor Aurora 1\\.0'.replace('\\', ''));
		expect(made.body).toContain(`https://hub.example/tasks/epics/${String(epicId)}\n`);
		// It has the name of its owner.
		expect((made.assignees ?? []).map(({ login }) => login)).toEqual(['iris-codes']);
	});

	it('has what is in the epic under it, and nothing else', async () => {
		await create();
		await tell();
		const its = await onGitHub({ task: id });
		await setEpic(db, people.manager, { task: id }, { from: undefined, to: epicId });
		await tell();
		expect(its.parent).toBeUndefined();

		await create({ epic: epicId });
		await tell();
		const first = await onGitHub({ epic: epicId });
		expect(its.parent).toBe(first.number);

		const other = (await addEpic(db, people.manager, 'Another one'))!;
		await create({ epic: other });
		await setEpic(db, people.manager, { task: id }, { from: epicId, to: other });
		await tell();
		expect(its.parent).toBe((await onGitHub({ epic: other })).number);

		await setEpic(db, people.manager, { task: id }, { from: other, to: undefined });
		await tell();
		expect(its.parent).toBeUndefined();
		asked.length = 0;
		await tell();
		expect(asked).toEqual([]);
	});

	it('has the issue of a post under it', async () => {
		const [idea] = await db
			.insert(post)
			.values({ kind: 'idea', title: 'Rain', body: 'x' })
			.returning({ id: post.id });
		await startWork(db, 'ideas', idea!.id, people.founder, { project });
		await setEpic(db, people.manager, idea!.id, { from: undefined, to: epicId });
		await create({ epic: epicId });
		await tell();
		const above = await onGitHub({ epic: epicId });
		expect((await onGitHub(idea!.id)).parent).toBe(above.number);
	});

	it('loses what was under it when it is taken back', async () => {
		await create();
		await create({ epic: epicId });
		await setEpic(db, people.manager, { task: id }, { from: undefined, to: epicId });
		await tell();
		const its = await onGitHub({ task: id });
		expect(its.parent).toBeDefined();
		await leaveIssue(db, { epic: epicId }, people.manager);
		await tell();
		expect(its.parent).toBeUndefined();
		expect(its.state).toBe('open');
	});

	it('is closed and opened with the epic, and never the other way round', async () => {
		await create({ epic: epicId });
		await tell();
		const made = await onGitHub({ epic: epicId });
		expect(await closeEpic(db, people.manager, epicId, 0)).toBe('done');
		await tell();
		expect(made).toMatchObject({ state: 'closed', state_reason: 'completed' });
		expect(await reopenEpic(db, people.manager, epicId)).toBe('done');
		await tell();
		expect(made).toMatchObject({ state: 'open' });
		Object.assign(made, { state: 'closed', state_reason: 'completed' });
		await follow();
		expect((await readEpic(db, epicId))!.closedAt).toBeFalsy();
	});

	it('has the labels of the epic, both ways', async () => {
		const known = await labelled('render');
		await setEpicLabel(db, people.manager, epicId, known, true);
		await create({ epic: epicId });
		await tell();
		const made = await onGitHub({ epic: epicId });
		expect((await onHub({ epic: epicId }))!.labels).toEqual(['render']);
		made.labels = ['render', 'ui'];
		await follow();
		expect((await readEpic(db, epicId))!.labels).toEqual(['render', 'ui']);
	});
});

it('goes with the account of who linked theirs, and stays', async () => {
	await create();
	await tell();
	expect(await db.$count(githubAccount)).toBe(2);
	const [newest] = (await readActivity(db, 1)).rows;
	expect(newest).toMatchObject({ who: 'manager.test', deed: { is: 'issue' } });
});
