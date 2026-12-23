import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { readPostNumber, readTitle } from '#lib/address.ts';
import { LONGEST_SEARCH, readTyped } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import { readSentences, readVersion } from '#lib/progress.ts';
import { database, type Database } from '#lib/server/db/index.ts';
import {
	closeEpic,
	editEpic,
	findForEpic,
	highlightEpic,
	readEpic,
	readTitleOf,
	reopenEpic,
	setEpic,
	setEpicLabel
} from '#lib/server/epics.ts';
import type { Given } from '#lib/server/giving.ts';
import { allowed } from '#lib/server/guard.ts';
import { readLabels } from '#lib/server/labels.ts';
import { readWorkers } from '#lib/server/work.ts';
import { can } from '#lib/roles.ts';
import { LONGEST_GOAL, type EpicAnswer } from '#lib/tasks.ts';
import type { Actions, PageServerLoad, PageServerLoadEvent } from './$types';

type Event = RequestEvent<PageServerLoadEvent['params']>;

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'tasks');
	const { id } = event.params;
	const db = await database();
	const epic = await readEpic(db, id);
	if (!epic) error(404, 'No such epic');
	// What it takes to change it, for who may. Once it is closed, it only opens again.
	const changes = can(person, 'epics') && !epic.closedAt;
	const find = changes
		? readTyped(event.url.searchParams.get('find') ?? '').slice(0, LONGEST_SEARCH)
		: '';
	const [labels, owners, found] = await Promise.all([
		readLabels(db),
		changes ? readWorkers(db, person.id) : [],
		find ? findForEpic(db, id, find) : undefined
	]);
	return {
		epic,
		labels,
		owners: owners.map(({ id, username }) => ({ id, username })),
		changes,
		find,
		found,
		now: new Date()
	};
};

const did = (done: EpicAnswer) => done;

/** What an action is about. */
const readId = (form: FormData, field: string) => readPostNumber(typed(form, field)) ?? 0;

/** Who asks, and what they sent. */
async function asked(event: Event) {
	const person = allowed(event, 'epics');
	return {
		person,
		db: await database(),
		id: event.params.id,
		form: await event.request.formData()
	};
}

function answer(done: Given, what: EpicAnswer) {
	if (done === 'done') return did(what);
	if (done === 'changed') return fail(409, { why: 'changed' as const });
	error(done === 'gone' ? 404 : 403, 'Not possible');
}

/** Puts something in this epic, or takes it out of it. */
async function group(event: Event, wanted: boolean) {
	const { person, db, id, form } = await asked(event);
	const of = typed(form, 'task') ? 'task' : 'post';
	const its = readId(form, of);
	const thing = of === 'task' ? { task: its } : its;
	const where = wanted
		? { from: readId(form, 'from') || undefined, to: id }
		: { from: id, to: undefined };
	const done = await setEpic(db, person, thing, where);
	return answer(done, { done: wanted ? 'put' : 'out', item: await named(db, of, its) });
}

async function named(db: Database, of: 'task' | 'post', id: number) {
	const title = await readTitleOf(db, of === 'task' ? { task: id } : id);
	return { of, id, title: title ?? '' };
}

export const actions: Actions = {
	/** What it says, and who answers for it. What was typed comes back when it is not saved. */
	edit: async (event) => {
		const { person, db, id, form } = await asked(event);
		const text = {
			title: readTitle(typed(form, 'title')),
			goal: readTyped(typed(form, 'goal')),
			owner: typed(form, 'owner') || undefined,
			release: typed(form, 'release').trim()
		};
		const release = readVersion(text.release);
		if (!text.title) return fail(400, { ...text, edit: 'title' as const });
		if (text.goal.length > LONGEST_GOAL) return fail(400, { ...text, edit: 'goal' as const });
		if (text.release && !release) return fail(400, { ...text, edit: 'release' as const });
		const version = typed(form, 'version');
		const done = await editEpic(db, person, id, { ...text, release, version });
		if (done === 'changed') return fail(409, { ...text, edit: done });
		return answer(done, { done: 'saved' });
	},

	highlight: async (event) => {
		const { person, db, id, form } = await asked(event);
		const wanted = typed(form, 'wanted') === 'yes';
		const why = readSentences(typed(form, 'text'));
		if ('why' in why && why.why === 'long') return fail(400, { why: why.why });
		const done = await highlightEpic(db, person, id, wanted, 'text' in why ? why.text : undefined);
		return answer(done, { done: wanted ? 'highlighted' : 'unhighlighted' });
	},

	/** One label more, or one less. */
	label: async (event) => {
		const { person, db, id, form } = await asked(event);
		const wanted = typed(form, 'put-on') !== '';
		const label = readId(form, wanted ? 'put-on' : 'take-off');
		if (!(await setEpicLabel(db, person, id, label, wanted))) error(404, 'No such label');
		return did({ done: 'saved' });
	},

	put: (event) => group(event, true),
	takeOut: (event) => group(event, false),

	close: async (event) => {
		const { person, db, id, form } = await asked(event);
		// Zero is not a number of a post, and it is the usual one here.
		const open = Number(typed(form, 'open'));
		return answer(await closeEpic(db, person, id, open), { done: 'closed' });
	},

	reopen: async (event) => {
		const { person, db, id } = await asked(event);
		return answer(await reopenEpic(db, person, id), { done: 'opened' });
	}
};
