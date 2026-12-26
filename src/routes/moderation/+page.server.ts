import { fail, type RequestEvent } from '@sveltejs/kit';
import { MOST_SKIPPED, readNumbers } from '#lib/address.ts';
import { BELL } from '#lib/bell.ts';
import { boardOf } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import type { Answered, Decided } from '#lib/moderation.ts';
import { readSentences } from '#lib/progress.ts';
import { can } from '#lib/roles.ts';
import { readInEnglish } from '#lib/server/ai/english.ts';
import { countBlocks } from '#lib/server/blocks.ts';
import { database } from '#lib/server/db/index.ts';
import { readMeans, readPlace } from '#lib/server/github/connection.ts';
import { tellGitHubNow } from '#lib/server/github/tell.ts';
import { allowed } from '#lib/server/guard.ts';
import {
	decideHeld,
	decidePicture,
	hideReported,
	hideSpam,
	keepApart,
	keepReported,
	markReported,
	mergePosts,
	notSpam,
	putOff,
	readPair,
	readQueue,
	undoDecision
} from '#lib/server/moderation.ts';
import { moveTo, startWork, takeBack } from '#lib/server/steps.ts';
import { readNamed } from '#lib/server/to-decide.ts';
import type { Actions, PageServerLoad } from './$types';

// The moderation queue (docs/SPEC.md, section 7.1): one post at a time.

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'moderation');
	const db = await database();
	const now = new Date();
	const read = (name: string, most?: number) =>
		readNumbers(event.url.searchParams.get(name) ?? '', most);
	const skipped = read('skipped', MOST_SKIPPED);
	// Two posts someone wants to compare come before what waits.
	const [one, other] = can(person, 'merge-duplicates') ? read('pair') : [];
	const [pair, queue, blocked] = await Promise.all([
		one && other ? readPair(db, one, other, person.id) : undefined,
		readQueue(db, person, skipped, now),
		countBlocks(db, now)
	]);
	// Nothing waits: the next one shows by itself. What they decide about stays as it is.
	if (!pair && !queue.now) event.depends(BELL);
	const item = queue.now?.item;
	const both = pair ?? (item?.is === 'double' ? item.pair : undefined);
	const alone = item && item.is !== 'double' ? [item.post] : [];
	const shown = (both ? [both.goes, both.stays] : alone).map(({ id }) => id);
	const translated = await readInEnglish(db, shown);
	return { pair, queue, blocked, skipped, translated, english: read('english'), now };
};

/** The posts a button is about. */
async function readForm({ request }: RequestEvent) {
	const form = await request.formData();
	const read = (field: string) => readNumbers(typed(form, field))[0] ?? 0;
	return { form, id: read('id'), other: read('other') };
}

/** What was decided, or that someone else was faster. */
const said = (decided: Decided | undefined, undone = false) =>
	decided
		? { decided, undone }
		: fail(409, { why: undone ? ('late' as const) : ('changed' as const) });

const changed = () => fail(409, { why: 'changed' as const });

/** Whoever decides, from the queue. */
function decider(event: RequestEvent) {
	allowed(event, 'moderation');
	return allowed(event, 'approve-posts');
}

/** The team will do it: the post gets its issue on GitHub, or has it opened again. */
async function start(event: RequestEvent, what: 'started' | 'opened-again') {
	const person = decider(event);
	const { form, id } = await readForm(event);
	if (what === 'started' && typed(form, 'sure') !== 'yes') return { sure: id };
	const [db, means] = await Promise.all([database(), readMeans()]);
	const [about, place] = await Promise.all([readNamed(db, id), readPlace(db)]);
	if (!about) return changed();
	if (!place) return fail(409, { why: 'failed' as const });
	const anyway = typed(form, 'anyway') === 'yes';
	const given = { project: place.project, anyway };
	const done = await startWork(db, boardOf(about.kind), id, person, given);
	if ('refused' in done) {
		return done.refused === 'frozen' ? fail(409, { why: done.refused }) : changed();
	}
	await tellGitHubNow(db, means);
	const step = what === 'started' ? done.step : undefined;
	const answered: Answered = { what, post: about, step };
	return { answered, undone: false };
}

/** What someone reported: the post, or a comment of it. */
async function aboutReport(event: RequestEvent, answer: typeof hideReported) {
	const person = allowed(event, 'moderation');
	const { form, id: postId } = await readForm(event);
	const commentId = readNumbers(typed(form, 'comment'))[0];
	// Always there: an answer about a text that changed since is refused.
	const version = typed(form, 'version');
	const done = await answer(await database(), person, { postId, commentId, version });
	return done === 'edited' ? fail(409, { why: done }) : said(done);
}

async function aboutPicture(event: RequestEvent, what: 'adult' | 'not-adult') {
	const person = allowed(event, 'moderation');
	const { form, id } = await readForm(event);
	return said(await decidePicture(await database(), person, id, typed(form, 'picture'), what));
}

export const actions: Actions = {
	publish: async (event) => {
		const person = allowed(event, 'moderation');
		const { id } = await readForm(event);
		return said(await decideHeld(await database(), person, id, 'publish'));
	},

	reject: async (event) => {
		const person = allowed(event, 'moderation');
		const { id } = await readForm(event);
		return said(await decideHeld(await database(), person, id, 'reject'));
	},

	merge: async (event) => {
		const person = allowed(event, 'merge-duplicates');
		const { id, other } = await readForm(event);
		return said(await mergePosts(await database(), person, id, other));
	},

	separate: async (event) => {
		const person = allowed(event, 'merge-duplicates');
		const { id, other } = await readForm(event);
		return said(await keepApart(await database(), person, id, other));
	},

	hide: async (event) => {
		const person = allowed(event, 'moderation');
		const { id } = await readForm(event);
		return said(await hideSpam(await database(), person, id));
	},

	notSpam: async (event) => {
		const person = allowed(event, 'moderation');
		const { id } = await readForm(event);
		return said(await notSpam(await database(), person, id));
	},

	hideReported: (event) => aboutReport(event, hideReported),
	keep: (event) => aboutReport(event, keepReported),
	markReported: (event) => aboutReport(event, markReported),

	adult: (event) => aboutPicture(event, 'adult'),
	notAdult: (event) => aboutPicture(event, 'not-adult'),

	start: (event) => start(event, 'started'),
	openAgain: (event) => start(event, 'opened-again'),

	notYet: async (event) => {
		const person = decider(event);
		const { id } = await readForm(event);
		return said(await putOff(await database(), person, id));
	},

	decline: async (event) => {
		const person = decider(event);
		const { form, id } = await readForm(event);
		const read = readSentences(typed(form, 'text'));
		if ('why' in read) return fail(400, { why: read.why });
		const db = await database();
		const about = await readNamed(db, id);
		if (!about) return changed();
		const { status: from, ...post } = about;
		const move = { from, to: 'declined', why: read.text } as const;
		const done = await moveTo(db, boardOf(post.kind), id, person, move);
		if ('refused' in done) return changed();
		await tellGitHubNow(db, await readMeans());
		const answered: Answered = { what: 'declined', post, step: done.step };
		return { answered, undone: false };
	},

	/** Undo, of what is kept with the steps of a post. */
	takeBack: async (event) => {
		const person = decider(event);
		const { form, id } = await readForm(event);
		const step = readNumbers(typed(form, 'step'))[0] ?? 0;
		const db = await database();
		const about = await readNamed(db, id);
		const taken = about && (await takeBack(db, boardOf(about.kind), id, step, person.id));
		if (!taken) return fail(409, { why: 'late' as const });
		await tellGitHubNow(db, await readMeans());
		const answered: Answered = { what: 'started', post: about };
		return { answered, undone: true };
	},

	undo: async (event) => {
		const person = allowed(event, 'moderation');
		const { id } = await readForm(event);
		return said(await undoDecision(await database(), person, id), true);
	}
};
