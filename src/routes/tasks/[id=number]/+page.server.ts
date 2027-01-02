import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { readPostNumber, readTitle } from '#lib/address.ts';
import { LONGEST_BODY, LONGEST_TITLE, readTyped } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import { readSentences } from '#lib/progress.ts';
import { readComment } from '#lib/server/comments.ts';
import { database, type Database } from '#lib/server/db/index.ts';
import { readEpicNames, setEpic } from '#lib/server/epics.ts';
import { giveTo, highlight, readGiving, undoWork, type Given } from '#lib/server/giving.ts';
import { readMeans } from '#lib/server/github/connection.ts';
import { leaveIssue } from '#lib/server/github/issues.ts';
import { createIssue, linkIssue, readOnGitHub } from '#lib/server/github/link.ts';
import { tellGitHubNow } from '#lib/server/github/tell.ts';
import { hurry } from '#lib/server/github/watch.ts';
import { allowed } from '#lib/server/guard.ts';
import { readLabels } from '#lib/server/labels.ts';
import { HourlyLimit } from '#lib/server/limit.ts';
import { readPictures } from '#lib/server/pictures.ts';
import { addRelated, findToRelate, readRelated, relateTasks } from '#lib/server/related.ts';
import {
	addTaskComment,
	editTask,
	editTaskComment,
	linkTask,
	moveTask,
	putTaskCommentBack,
	readTask,
	removeTask,
	removeTaskComment,
	setPriority,
	setTaskLabel,
	undoMove
} from '#lib/server/tasks.ts';
import { readTestsFor } from '#lib/server/tests.ts';
import {
	isTaskOver,
	readColumn,
	readPriority,
	STARTS,
	type NotRelated,
	type TaskDid
} from '#lib/tasks.ts';
import type { Actions, PageServerLoad, PageServerLoadEvent } from './$types';

type Event = RequestEvent<PageServerLoadEvent['params']>;

/** Comments one person writes. */
const written = new HourlyLimit(60);

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'tasks');
	// Before anything is read: what comes meanwhile is still news.
	const now = new Date();
	const db = await database();
	const find = readTyped(event.url.searchParams.get('find') ?? '').slice(0, LONGEST_TITLE);
	const [task, related, found, labels, epics, tests] = await Promise.all([
		readTask(db, event.params.id, person, now),
		readRelated(db, event.params.id),
		find ? findToRelate(db, event.params.id, find) : undefined,
		readLabels(db),
		readEpicNames(db),
		readTestsFor(db, person, { task: event.params.id })
	]);
	if (!task) error(404, 'No such task');
	const isOpen = !isTaskOver(task.column);
	const github = await readOnGitHub(db, { task: task.id }, person, isOpen, now);
	return { task, related, find, found, labels, epics, tests, github, now };
};

const did = (done: TaskDid) => ({ done });

/** What an action is about. */
const readId = (form: FormData, field: string) => readPostNumber(typed(form, field)) ?? 0;

/** Who asks, and what they sent. */
async function asked(event: Event) {
	const person = allowed(event, 'tasks');
	return {
		person,
		db: await database(),
		id: event.params.id,
		form: await event.request.formData()
	};
}

/** Its issue on GitHub goes along with it. */
async function tell(db: Database, what: TaskDid) {
	await tellGitHubNow(db, await readMeans());
	return did(what);
}

async function answer(db: Database, done: Given, what: TaskDid) {
	if (done === 'done') return tell(db, what);
	if (done === 'changed') return fail(409, { team: 'changed' as const });
	error(done === 'gone' ? 404 : 403, 'Not possible');
}

const notRelated = (related: NotRelated | 'title') =>
	fail({ gone: 404, itself: 400, many: 409, title: 400 }[related], { related });

const late = () => fail(409, { team: 'late' as const });
const gone = (comment: number) => fail(404, { comment, why: 'gone' as const });

export const actions: Actions = {
	move: async (event) => {
		const { person, db, id, form } = await asked(event);
		const [from, to] = [readColumn(typed(form, 'from')), readColumn(typed(form, 'to'))];
		if (!from || !to) error(400, 'No such column');
		return answer(db, await moveTask(db, person, id, { from, to }), 'worked');
	},

	undoMove: async (event) => {
		const { person, db, id, form } = await asked(event);
		return (await undoMove(db, person, id, readId(form, 'step'))) ? tell(db, 'undone') : late();
	},

	/** "Assign to…", "I'll take it" and "Let go". */
	assign: async (event) => {
		const { person, db, id, form } = await asked(event);
		return answer(
			db,
			await giveTo(db, person, { task: id }, readGiving(form, person.id)),
			'worked'
		);
	},

	highlight: async (event) => {
		const { person, db, id, form } = await asked(event);
		const wanted = typed(form, 'wanted') === 'yes';
		const why = readSentences(typed(form, 'text'));
		if ('why' in why && why.why === 'long') return fail(400, { team: why.why });
		const said = 'text' in why ? why.text : undefined;
		return answer(db, await highlight(db, person, { task: id }, wanted, said), 'worked');
	},

	undoWork: async (event) => {
		const { person, db, form } = await asked(event);
		return (await undoWork(db, person, readId(form, 'work'))) ? tell(db, 'undone') : late();
	},

	priority: async (event) => {
		const { person, db, id, form } = await asked(event);
		const [from, to] = [readPriority(typed(form, 'from')), readPriority(typed(form, 'to'))];
		return answer(db, await setPriority(db, person, id, { from, to }), 'saved');
	},

	epic: async (event) => {
		const { person, db, id, form } = await asked(event);
		const read = (field: string) => readId(form, field) || undefined;
		const wanted = { from: read('from'), to: read('to') };
		return answer(db, await setEpic(db, person, { task: id }, wanted), 'saved');
	},

	/** One label more, or one less. */
	label: async (event) => {
		const { person, db, id, form } = await asked(event);
		const wanted = typed(form, 'put-on') !== '';
		const label = readId(form, wanted ? 'put-on' : 'take-off');
		const done = await setTaskLabel(db, person, id, label, wanted);
		return done === 'frozen' ? fail(409, { team: done }) : answer(db, done, 'saved');
	},

	/** Its title and its text. What was typed always comes back when it is not saved. */
	edit: async (event) => {
		const { person, db, id, form } = await asked(event);
		const text = { title: readTitle(typed(form, 'title')), body: readTyped(typed(form, 'body')) };
		if (!text.title) return fail(400, { ...text, edit: 'title' as const });
		if (text.body.length > LONGEST_BODY) return fail(400, { ...text, edit: 'long' as const });
		const pictures = await readPictures(form, person.id);
		if ('why' in pictures) {
			const name = pictures.why === 'picture' ? pictures.name : undefined;
			return fail(400, { ...text, edit: pictures.why, name });
		}
		const version = typed(form, 'version');
		const done = await editTask(db, id, { ...text, pictures, version });
		if (done === 'changed') return fail(409, { ...text, edit: done });
		return answer(db, done, 'saved');
	},

	/** The problem or the idea it is for. */
	link: async (event) => {
		const { db, id, form } = await asked(event);
		const from = readId(form, 'from') || undefined;
		const text = typed(form, 'text');
		const to = readPostNumber(text);
		if (text && !to) return fail(400, { team: 'number' as const });
		const done = await linkTask(db, id, { from, to });
		return done === 'gone' ? fail(404, { team: 'number' as const }) : answer(db, done, 'saved');
	},

	/** Another task goes with it, or not any more. */
	relate: async (event) => {
		const { db, id, form } = await asked(event);
		const other = [readId(form, 'task')];
		const wanted = typed(form, 'wanted') === 'yes';
		const done = await relateTasks(db, id, wanted ? { add: other } : { remove: other });
		return done === 'done' ? did('related') : notRelated(done);
	},

	/** A new task that goes with it. */
	addRelated: async (event) => {
		const { person, db, id, form } = await asked(event);
		const title = readTitle(typed(form, 'title'));
		const column = STARTS.find((one) => one === typed(form, 'column'));
		if (!title) return notRelated('title');
		const made = await addRelated(db, person, title, { column, to: [id] });
		return typeof made === 'number' ? did('related') : notRelated(made);
	},

	/** It gets its issue on GitHub. */
	issue: async (event) => {
		const { person, db, id, form } = await asked(event);
		const done = await createIssue(db, person, { task: id }, typed(form, 'anyway') === 'yes');
		if (typeof done === 'object') return fail(done.status, { team: done.why });
		return answer(db, done, 'issued');
	},

	/** The issue is on GitHub already. */
	issueLink: async (event) => {
		const { person, db, id, form } = await asked(event);
		const text = typed(form, 'text');
		const done = await linkIssue(db, await readMeans(), person, { task: id }, text);
		if (typeof done === 'object') return fail(done.status, { team: done.why, by: done.by });
		// Someone may work on it already.
		if (done === 'done') hurry();
		return answer(db, done, 'issued');
	},

	unlink: async (event) => {
		const { person, db, id } = await asked(event);
		return (await leaveIssue(db, { task: id }, person)) ? tell(db, 'unlinked') : late();
	},

	/** The list says that it is gone, and can put it back. */
	remove: async (event) => {
		const { person, db, id } = await asked(event);
		if (await removeTask(db, person, id)) await tellGitHubNow(db, await readMeans());
		redirect(303, `/tasks?removed=${String(id)}`);
	},

	comment: async (event) => {
		const { person, db, id, form } = await asked(event);
		const text = typed(form, 'body');
		const pictures = await readPictures(form, person.id);
		if ('why' in pictures) return fail(400, { text, ...pictures });
		const read = readComment(text, pictures.added.length);
		if ('why' in read) return fail(400, { text, ...read });
		const wait = written.take(person.id);
		if (wait) return fail(429, { text, why: 'too-many' as const, ...wait });
		if (!(await addTaskComment(db, person, id, read.body, pictures.added))) {
			error(404, 'No such task');
		}
		return did('commented');
	},

	editComment: async (event) => {
		const { person, db, id, form } = await asked(event);
		const comment = readId(form, 'id');
		const pictures = await readPictures(form, person.id);
		if ('why' in pictures) return fail(400, { comment, ...pictures });
		const read = readComment(typed(form, 'body'), pictures.added.length + pictures.kept.length);
		if ('why' in read) return fail(400, { comment, ...read });
		const own = { task: id, id: comment, by: person };
		return (await editTaskComment(db, own, read.body, pictures)) ? did('commented') : gone(comment);
	},

	removeComment: async (event) => {
		const { person, db, id, form } = await asked(event);
		const comment = readId(form, 'id');
		const own = { task: id, id: comment, by: person };
		return (await removeTaskComment(db, own)) ? did('removed') : gone(comment);
	},

	undoComment: async (event) => {
		const { person, db, id, form } = await asked(event);
		const comment = readId(form, 'id');
		const own = { task: id, id: comment, by: person };
		return (await putTaskCommentBack(db, own)) ? did('back') : gone(comment);
	}
};
