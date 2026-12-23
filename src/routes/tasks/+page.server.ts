import { error, fail } from '@sveltejs/kit';
import { readPostNumber, readTitle } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import { database, type Database } from '#lib/server/db/index.ts';
import { readEpicNames } from '#lib/server/epics.ts';
import { readMeans } from '#lib/server/github/connection.ts';
import { tellGitHubNow } from '#lib/server/github/tell.ts';
import { allowed } from '#lib/server/guard.ts';
import { readLabels } from '#lib/server/labels.ts';
import {
	addTask,
	moveTask,
	putTaskBack,
	readMoved,
	readRemoved,
	readTaskBoard,
	readTaskList,
	undoMove
} from '#lib/server/tasks.ts';
import { readTaskRoles, readWorkers } from '#lib/server/work.ts';
import { MOST_ROWS } from '#lib/board.ts';
import { readColumn, readTaskSearch, type BoardAnswer } from '#lib/tasks.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'tasks');
	const params = event.url.searchParams;
	const search = readTaskSearch(params);
	const removed = readPostNumber(params.get('removed') ?? '');
	const db = await database();
	const [found, menu, gone] = await Promise.all([
		search.view === 'list'
			? readTaskList(db, person.id, search)
			: readTaskBoard(db, person.id, search).then((groups) => ({ groups, more: false })),
		readMenu(db, person.id),
		removed ? readRemoved(db, person.id, removed) : undefined
	]);
	return {
		search,
		groups: found.groups,
		more: found.more && search.rows < MOST_ROWS,
		menu,
		me: person.id,
		removed: gone
	};
};

/** What the tasks can be sorted out by: who, a label or an epic. */
async function readMenu(db: Database, me: string) {
	const [workers, labels, epics] = await Promise.all([
		readTaskRoles(db).then((roles) => readWorkers(db, me, roles)),
		readLabels(db),
		readEpicNames(db)
	]);
	return {
		others: workers.filter((one) => !one.me).map(({ id, username }) => ({ id, username })),
		labels: labels.map(({ id, name }) => ({ id, name })),
		epics
	};
}

const refuse = (status: number, answer: BoardAnswer) => fail(status, answer);

/** What an action is about. */
const readId = (form: FormData, field: string) => readPostNumber(typed(form, field)) ?? 0;

export const actions: Actions = {
	/** A line, and it is there. */
	add: async (event) => {
		const person = allowed(event, 'tasks');
		const title = readTitle(typed(await event.request.formData(), 'title'));
		if (!title) return refuse(400, { why: 'empty' });
		const id = await addTask(await database(), person, title);
		return { done: 'added', task: { id, title, column: 'backlog' } } satisfies BoardAnswer;
	},

	move: async (event) => {
		const person = allowed(event, 'tasks');
		const form = await event.request.formData();
		const id = readId(form, 'task');
		const [from, to] = [readColumn(typed(form, 'from')), readColumn(typed(form, 'to'))];
		if (!from || !to) error(400, 'No such column');
		const db = await database();
		const done = await moveTask(db, person, id, { from, to });
		const task = done === 'done' && (await readMoved(db, id, person.id));
		if (!task) return refuse(409, { why: 'changed' });
		await tellGitHubNow(db, await readMeans());
		return { done: 'moved', task } satisfies BoardAnswer;
	},

	undo: async (event) => {
		const person = allowed(event, 'tasks');
		const form = await event.request.formData();
		const id = readId(form, 'task');
		const db = await database();
		const undone = await undoMove(db, person, id, readId(form, 'step'));
		const task = undone && (await readMoved(db, id, person.id));
		if (!task) return refuse(409, { why: 'late' });
		await tellGitHubNow(db, await readMeans());
		return { done: 'undone', task } satisfies BoardAnswer;
	},

	/** Undo, for one that was removed. */
	putBack: async (event) => {
		const person = allowed(event, 'tasks');
		const id = readId(await event.request.formData(), 'task');
		const db = await database();
		const task = (await putTaskBack(db, person, id)) && (await readMoved(db, id, person.id));
		if (!task) return refuse(409, { why: 'late' });
		await tellGitHubNow(db, await readMeans());
		return { done: 'back', task } satisfies BoardAnswer;
	}
};
