import { fail, type RequestEvent } from '@sveltejs/kit';
import { LONGEST_TITLE } from '#lib/board.ts';
import { readCrashPlace, type CrashAnswer, type CrashAsk } from '#lib/crashes.ts';
import { typed } from '#lib/form.ts';
import { loadMessages } from '#lib/i18n/index.ts';
import { readTitle } from '#lib/address.ts';
import { readVersion } from '#lib/progress.ts';
import {
	decideCrash,
	findProblem,
	undoCrashDecision,
	type Decided
} from '#lib/server/crashes/decide.ts';
import { readCrashes } from '#lib/server/crashes/groups.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad } from './$types';

// The crashes of the viewer (docs/SPEC.md, section 7.7): for who has the right to see them.

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'crashes');
	const place = readCrashPlace(event.url.searchParams);
	const [db, texts] = await Promise.all([database(), loadMessages(event.locals.locale)]);
	const now = new Date();
	return { ...(await readCrashes(db, person.id, place, texts.crashes.kinds, now)), place, now };
};

/** Who presses, and what the form says. A number that the database cannot have is 0. */
async function read(event: RequestEvent) {
	const person = allowed(event, 'crashes');
	const form = await event.request.formData();
	const number = (field: string) => {
		const text = typed(form, field);
		return /^[1-9][0-9]{0,8}$/.test(text) ? Number(text) : 0;
	};
	return { person, id: number('id'), made: number('made'), text: typed(form, 'text') };
}

async function decide(person: { id: string }, id: number, decided: Decided) {
	const answer: CrashAnswer = { id, done: decided.what };
	if (await decideCrash(await database(), person, id, decided)) return answer;
	return fail(404, { id, why: 'gone' } satisfies CrashAnswer);
}

/** The box stays open, with what was typed. */
const refuse = (id: number, ask: CrashAsk, text: string, why: 'wrong' | 'long' = 'wrong') =>
	fail(400, { id, why, ask, text } satisfies CrashAnswer);

export const actions: Actions = {
	name: async (event) => {
		const { person, id, text } = await read(event);
		const title = readTitle(text);
		if (!title) return refuse(id, 'title', text);
		// Nothing is cut without a word.
		if (text.trim().length > LONGEST_TITLE) return refuse(id, 'title', text, 'long');
		return decide(person, id, { what: 'named', text: title });
	},

	link: async (event) => {
		const { person, id, text } = await read(event);
		const postId = await findProblem(await database(), text);
		if (!postId) return refuse(id, 'problem', text);
		return decide(person, id, { what: 'linked', postId });
	},

	unlink: async (event) => {
		const { person, id } = await read(event);
		return decide(person, id, { what: 'linked', postId: null });
	},

	fix: async (event) => {
		const { person, id, text } = await read(event);
		const version = readVersion(text);
		if (!version) return refuse(id, 'version', text);
		return decide(person, id, { what: 'fixed', text: version });
	},

	driver: async (event) => {
		const { person, id } = await read(event);
		return decide(person, id, { what: 'driver' });
	},

	open: async (event) => {
		const { person, id } = await read(event);
		return decide(person, id, { what: 'open' });
	},

	undo: async (event) => {
		const { person, id, made } = await read(event);
		const went = await undoCrashDecision(await database(), person, made);
		const answer: CrashAnswer = went === 'done' ? { id, done: 'undone' } : { id, why: 'late' };
		return went === 'done' ? answer : fail(409, answer);
	}
};
