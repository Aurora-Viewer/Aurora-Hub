import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { readPostNumber } from '#lib/address.ts';
import { boardOf, readCommentsShown, STATUSES, type Answer, type Done } from '#lib/board.ts';
import type { IssueLine } from '#lib/github.ts';
import { can, isTeam } from '#lib/roles.ts';
import { readInEnglish } from '#lib/server/ai/english.ts';
import { readPost, setFollow, setVote } from '#lib/server/board.ts';
import {
	addComment,
	editComment,
	putCommentBack,
	readComment,
	readComments,
	removeComment,
	setHelped
} from '#lib/server/comments.ts';
import { database, type Database } from '#lib/server/db/index.ts';
import { typed } from '#lib/form.ts';
import { readReport } from '#lib/reports.ts';
import { readMeans, readPlace } from '#lib/server/github/connection.ts';
import { leaveIssue, readIssue } from '#lib/server/github/issues.ts';
import { findIssue } from '#lib/server/github/link.ts';
import { tellGitHubNow } from '#lib/server/github/tell.ts';
import type { PostLabels } from '#lib/labels.ts';
import { readSentences, readVersion } from '#lib/progress.ts';
import { isFrozen } from '#lib/server/freeze.ts';
import { allowed, inTeam, signedIn } from '#lib/server/guard.ts';
import { readStop } from '#lib/server/settings.ts';
import type { Stopped } from '#lib/settings.ts';
import {
	justHidPost,
	removePhoto,
	setCommentHidden,
	setPostHidden,
	type Outcome
} from '#lib/server/hiding.ts';
import { giveTo, highlight, readGiving, undoWork, type Given } from '#lib/server/giving.ts';
import { readEpicNames, readEpicOf, setEpic } from '#lib/server/epics.ts';
import { readCrashesOf } from '#lib/server/crashes/groups.ts';
import { readPictures } from '#lib/server/pictures.ts';
import { addLabel, readLabels, readLabelsOf, removeLabel, setLabel } from '#lib/server/labels.ts';
import { HourlyLimit } from '#lib/server/limit.ts';
import {
	readDoubles,
	readMerged,
	readPair,
	undoDecision,
	whereIsNow
} from '#lib/server/moderation.ts';
import { hurry } from '#lib/server/github/watch.ts';
import { addReport, readMyReports } from '#lib/server/reports.ts';
import { moveTo, postUpdate, readSteps, startWork, takeBack } from '#lib/server/steps.ts';
import { readTasksFor } from '#lib/server/tasks.ts';
import { readTestsFor } from '#lib/server/tests.ts';
import { readHolder, readPostWork } from '#lib/server/work.ts';
import type { PostPlan } from '#lib/tasks.ts';
import type { Actions, PageServerLoad, PageServerLoadEvent } from './$types';

type Event = RequestEvent<PageServerLoadEvent['params']>;

/** Comments one person writes. */
const written = new HourlyLimit(30);
/** What one person reports. */
const reported = new HourlyLimit(10);

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const db = await database();
	const { person } = locals;
	const viewer = person?.id;
	// Before anything is read: what comes meanwhile is still news.
	const now = new Date();
	const moderates = can(person, 'moderation');
	const post = await readPost(db, params.board, params.id, viewer, moderates);
	if (!post) {
		// Its old address still works. Not for ever: a merge can be undone.
		const there = await whereIsNow(db, params.id);
		if (there) redirect(302, `/${boardOf(there.kind)}/${String(there.id)}`);
		error(404, 'No such post');
	}
	const [
		progress,
		comments,
		merged,
		github,
		labels,
		holder,
		work,
		plan,
		tests,
		justHid,
		translated,
		crashes,
		doubles,
		mine
	] = await Promise.all([
		readSteps(db, post.id, viewer),
		readComments(db, post.id, readCommentsShown(url.searchParams), viewer, moderates),
		readMerged(db, post.id, person, now),
		readGitHub(db, post.id, person, now),
		person && isTeam(person.role) ? readItsLabels(db, post.id, now) : undefined,
		readHolder(db, post.id),
		// What matters most, and who may give it, stay in the team.
		person && isTeam(person.role) ? readPostWork(db, post.id, person, now) : undefined,
		readPlan(db, post.id, person),
		person ? readTestsFor(db, person, { post: post.id }) : [],
		moderates && post.hidden === 'rejected' && justHidPost(db, viewer, post.id),
		// For the team only.
		isTeam(person?.role) ? readInEnglish(db, [post.id]) : undefined,
		can(person, 'crashes') ? readCrashesOf(db, post.id) : [],
		can(person, 'merge-duplicates') ? readDoubles(db, post.id) : [],
		readMyReports(db, viewer, post.id, [])
	]);
	return {
		post: {
			...post,
			progress,
			justHid,
			holder: holder?.username,
			reported: mine.get('post') ?? null
		},
		comments,
		merged,
		github,
		labels,
		work,
		plan,
		tests,
		english: translated?.get(post.id),
		crashes,
		doubles,
		now
	};
};

/** What the page says of GitHub, to who works with it: is it connected, and the issue of the post. */
async function readGitHub(
	db: Database,
	id: number,
	person: App.Locals['person'],
	now: Date
): Promise<{ connected: boolean; issue: IssueLine | undefined } | undefined> {
	if (!person || !(can(person, 'approve-posts') || can(person, 'link-github'))) return undefined;
	const [place, issue] = await Promise.all([readPlace(db), readIssue(db, id, person, now)]);
	return { connected: place !== undefined, issue };
}

/** The tasks for this post, and its epic. Nobody who does not manage tasks gets any of it. */
async function readPlan(
	db: Database,
	id: number,
	person: App.Locals['person']
): Promise<PostPlan | undefined> {
	if (!can(person, 'tasks')) return undefined;
	const [tasks, epic, epics] = await Promise.all([
		readTasksFor(db, id),
		readEpicOf(db, id),
		can(person, 'epics') ? readEpicNames(db) : []
	]);
	return { tasks, epic, epics };
}

async function readItsLabels(db: Database, id: number, now: Date): Promise<PostLabels> {
	const [all, has, frozen] = await Promise.all([
		readLabels(db),
		readLabelsOf(db, id),
		isFrozen(db, id, now)
	]);
	return { all, has, frozen };
}

const did = (done: Done): Answer => ({ done });

/** What an action is about. One that is nobody's is not found. */
function readId(form: FormData, field: string): number {
	const id = Number(typed(form, field));
	return Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : 0;
}
async function aboutComment({ request }: RequestEvent) {
	const form = await request.formData();
	return { form, id: readId(form, 'id') };
}

/** What the team asked for is not possible any more, or never was. */
function refuse(why: 'gone' | 'changed' | 'not-theirs' | 'frozen') {
	if (why === 'changed' || why === 'frozen') return fail(409, { team: why });
	error(why === 'gone' ? 404 : 403, 'Not possible');
}

/** What was done with the work on the post. */
function worked(done: Given) {
	if (done === 'changed') return fail(409, { team: 'held' as const });
	return done === 'done' ? did('worked') : refuse(done);
}

const gone = (id: number) => fail(404, { comment: id, why: 'gone' as const });

function answer(outcome: Outcome, done: Done): Answer {
	if (outcome === 'done') return did(done);
	error(outcome === 'gone' ? 404 : 403, 'Not possible');
}

async function turnPost(event: Event, wanted: boolean) {
	const person = allowed(event, 'moderation');
	const { board, id } = event.params;
	const outcome = await setPostHidden(await database(), person, board, id, wanted);
	return answer(outcome, wanted ? 'hidden' : 'published');
}

async function turnComment(event: Event, wanted: boolean) {
	const person = allowed(event, 'moderation');
	const { id } = await aboutComment(event);
	const outcome = await setCommentHidden(await database(), person, event.params.id, id, wanted);
	return outcome === 'gone' ? gone(id) : answer(outcome, wanted ? 'hidden' : 'shown');
}

/** A page that was open before they could not write any more. What was typed stays on it. */
const stop = (why: Stopped, sent: { text?: string; comment?: number } = {}) =>
	fail(403, { ...sent, why });

export const actions: Actions = {
	vote: async (event) => {
		const person = signedIn(event);
		const { id } = person;
		const stopped = await readStop(await database(), person);
		if (stopped) return stop(stopped);
		const { board, id: postId } = event.params;
		const wanted = typed(await event.request.formData(), 'wanted') === 'yes';
		if (!(await setVote(await database(), board, postId, id, wanted))) error(404, 'No such post');
		return did(wanted ? 'voted' : 'unvoted');
	},

	follow: async (event) => {
		const { id } = signedIn(event);
		const { board, id: postId } = event.params;
		const wanted = typed(await event.request.formData(), 'wanted') === 'yes';
		if (!(await setFollow(await database(), board, postId, id, wanted))) {
			error(404, 'No such post');
		}
		return did(wanted ? 'followed' : 'unfollowed');
	},

	comment: async (event) => {
		const person = signedIn(event);
		const { id } = person;
		const { board, id: postId } = event.params;
		const form = await event.request.formData();
		const text = typed(form, 'body');
		const stopped = await readStop(await database(), person);
		if (stopped) return stop(stopped, { text });
		const pictures = await readPictures(form, id);
		if ('why' in pictures) return fail(400, { text, ...pictures });
		const read = readComment(text, pictures.added.length);
		if ('why' in read) return fail(400, { text, ...read });
		const wait = written.take(id);
		if (wait) return fail(429, { text, why: 'too-many' as const, ...wait });
		const db = await database();
		const answerTo = readId(form, 'answer');
		if (!(await addComment(db, board, postId, id, read.body, pictures.added, { answerTo }))) {
			error(404, 'No such post');
		}
		return did(answerTo ? 'answered' : 'posted');
	},

	edit: async (event) => {
		const person = signedIn(event);
		const { form, id } = await aboutComment(event);
		const stopped = await readStop(await database(), person);
		if (stopped) return stop(stopped, { comment: id });
		const pictures = await readPictures(form, person.id);
		if ('why' in pictures) return fail(400, { comment: id, ...pictures });
		const read = readComment(typed(form, 'body'), pictures.added.length + pictures.kept.length);
		if ('why' in read) return fail(400, { comment: id, ...read });
		const { body } = read;
		const db = await database();
		if (!(await editComment(db, event.params.id, id, person.id, body, pictures))) return gone(id);
		return did('saved');
	},

	remove: async (event) => {
		const person = signedIn(event);
		const { id } = await aboutComment(event);
		if (!(await removeComment(await database(), event.params.id, id, person.id))) return gone(id);
		return did('removed');
	},

	undo: async (event) => {
		const person = signedIn(event);
		const { id } = await aboutComment(event);
		if (!(await putCommentBack(await database(), event.params.id, id, person.id))) return gone(id);
		return did('back');
	},

	/** Tells the moderators about the post, or about one of its comments. */
	report: async (event) => {
		const person = signedIn(event);
		const { form, id } = await aboutComment(event);
		const sent = { fault: typed(form, 'fault'), words: typed(form, 'words') };
		if (person.blocked) return fail(403, { ...sent, report: 'blocked' as const });
		const read = readReport(sent.fault, sent.words);
		if ('why' in read) return fail(400, { ...sent, report: read.why });
		const wait = reported.take(person.id);
		if (wait) return fail(429, { ...sent, report: 'too-many' as const, ...wait });
		const { board, id: postId } = event.params;
		const about = { postId, commentId: id || undefined };
		const outcome = await addReport(await database(), person, board, about, read);
		return outcome === 'gone' && id ? gone(id) : answer(outcome, 'reported');
	},

	// What the team does: TeamHalf.svelte.

	move: async (event) => {
		const person = allowed(event, 'change-posts');
		const { board, id } = event.params;
		const form = await event.request.formData();
		const read = (field: string) => STATUSES.find((one) => one === typed(form, field));
		const [from, to] = [read('from'), read('to')];
		if (!from || !to) error(400, 'No such status');
		const releasedIn = to === 'released' ? readVersion(typed(form, 'text')) : undefined;
		if (to === 'released' && !releasedIn) return fail(400, { team: 'version' as const });
		const why = to === 'declined' ? readSentences(typed(form, 'text')) : { text: undefined };
		if ('why' in why) return fail(400, { team: why.why });
		const db = await database();
		const done = await moveTo(db, board, id, person, { from, to, releasedIn, why: why.text });
		if ('step' in done) {
			await tellGitHubNow(db, await readMeans());
			return did('moved');
		}
		return refuse(done.refused);
	},

	update: async (event) => {
		const person = inTeam(event);
		const { board, id } = event.params;
		const read = readSentences(typed(await event.request.formData(), 'text'));
		if ('why' in read) return fail(400, { team: read.why });
		if (!(await postUpdate(await database(), board, id, person, read.text))) {
			error(404, 'No such post');
		}
		return did('updated');
	},

	takeBack: async (event) => {
		const person = inTeam(event);
		const { board, id } = event.params;
		const step = readId(await event.request.formData(), 'step');
		const db = await database();
		const taken = await takeBack(db, board, id, step, person.id);
		if (!taken) return fail(409, { team: 'late' as const });
		await tellGitHubNow(db, await readMeans());
		return { done: 'undone', taken } satisfies Answer;
	},

	/** The team will do it: the post gets its issue on GitHub. */
	start: async (event) => {
		const person = allowed(event, 'approve-posts');
		const { board, id } = event.params;
		const anyway = typed(await event.request.formData(), 'anyway') === 'yes';
		const [db, means] = await Promise.all([database(), readMeans()]);
		const place = await readPlace(db);
		if (!place) return fail(409, { team: 'failed' as const });
		const done = await startWork(db, board, id, person, { project: place.project, anyway });
		if ('refused' in done) return refuse(done.refused);
		await tellGitHubNow(db, means);
		return did('started');
	},

	/** The issue is on GitHub already. */
	link: async (event) => {
		const person = allowed(event, 'link-github');
		const { board, id } = event.params;
		const text = typed(await event.request.formData(), 'text');
		const db = await database();
		const found = await findIssue(db, await readMeans(), text);
		if ('why' in found) return fail(found.status, { team: found.why, by: found.by });
		const done = await startWork(db, board, id, person, found);
		if ('refused' in done) return refuse(done.refused);
		// Someone may work on it already.
		hurry();
		return did('started');
	},

	unlink: async (event) => {
		const person = inTeam(event);
		const db = await database();
		if (!(await leaveIssue(db, event.params.id, person))) {
			return fail(409, { team: 'late' as const });
		}
		await tellGitHubNow(db, await readMeans());
		return did('unlinked');
	},

	/** One label more, or one less. */
	label: async (event) => {
		const person = allowed(event, 'change-posts');
		const { board, id } = event.params;
		const form = await event.request.formData();
		const wanted = typed(form, 'put-on') !== '';
		const db = await database();
		const about = readId(form, wanted ? 'put-on' : 'take-off');
		const done = await setLabel(db, board, id, person, about, wanted);
		if (done === 'gone') error(404, 'No such label');
		if (done === 'frozen') return fail(409, { team: done });
		await tellGitHubNow(db, await readMeans());
		return did('labelled');
	},

	/** Puts the post in an epic, or takes it out of the one it is in. */
	epic: async (event) => {
		const person = allowed(event, 'epics');
		const form = await event.request.formData();
		const read = (field: string) => readId(form, field) || undefined;
		const wanted = { from: read('from'), to: read('to') };
		const db = await database();
		const done = await setEpic(db, person, event.params.id, wanted);
		// Its issue goes under the one of the epic.
		if (done === 'done') await tellGitHubNow(db, await readMeans());
		if (done === 'changed') return fail(409, { team: 'held' as const });
		return done === 'done' ? did('grouped') : refuse(done);
	},

	/** The list of labels, for all posts. */
	addLabel: async (event) => {
		const person = allowed(event, 'labels-and-epics');
		const name = typed(await event.request.formData(), 'name');
		const done = await addLabel(await database(), person, name);
		return done === 'done' ? did('labelled') : fail(400, { team: done });
	},

	removeLabel: async (event) => {
		const person = allowed(event, 'labels-and-epics');
		const id = readId(await event.request.formData(), 'label');
		if (!(await removeLabel(await database(), person, id))) error(404, 'No such label');
		return did('labelled');
	},

	/** Shows this post beside another one: nothing is merged yet. */
	compare: async (event) => {
		const person = allowed(event, 'merge-duplicates');
		const other = readPostNumber(typed(await event.request.formData(), 'text')) ?? 0;
		const pair = await readPair(await database(), event.params.id, other, person.id);
		if (!pair) return fail(400, { team: 'number' as const });
		redirect(303, `/moderation?pair=${String(event.params.id)}.${String(other)}`);
	},

	/** "Assign to…", "I'll take it" and "Let go". */
	assign: async (event) => {
		const person = inTeam(event);
		const giving = readGiving(await event.request.formData(), person.id);
		const db = await database();
		const done = await giveTo(db, person, event.params.id, giving);
		await tellGitHubNow(db, await readMeans());
		return worked(done);
	},

	highlight: async (event) => {
		const person = allowed(event, 'assign');
		const form = await event.request.formData();
		const wanted = typed(form, 'wanted') === 'yes';
		const why = readSentences(typed(form, 'text'));
		if ('why' in why && why.why === 'long') return fail(400, { team: why.why });
		const said = 'text' in why ? why.text : undefined;
		return worked(await highlight(await database(), person, event.params.id, wanted, said));
	},

	undoWork: async (event) => {
		const person = inTeam(event);
		const id = readId(await event.request.formData(), 'work');
		const db = await database();
		if (!(await undoWork(db, person, id))) return fail(409, { team: 'late' as const });
		await tellGitHubNow(db, await readMeans());
		return did('undone');
	},

	unmerge: async (event) => {
		const person = allowed(event, 'merge-duplicates');
		const id = readId(await event.request.formData(), 'decision');
		const undone = await undoDecision(await database(), person, id);
		if (undone?.what !== 'merge') return fail(409, { team: 'late' as const });
		return did('unmerged');
	},

	ask: async (event) => {
		const person = inTeam(event);
		const { board, id } = event.params;
		const read = readSentences(typed(await event.request.formData(), 'text'));
		if ('why' in read) return fail(400, { team: read.why });
		const asking = { question: true };
		if (!(await addComment(await database(), board, id, person.id, read.text, [], asking))) {
			error(404, 'No such post');
		}
		return did('asked');
	},

	helps: async (event) => {
		const person = inTeam(event);
		const { form, id } = await aboutComment(event);
		const wanted = typed(form, 'wanted') === 'yes';
		const done = await setHelped(await database(), event.params.id, id, person.id, wanted);
		return done ? did(wanted ? 'helped' : 'unhelped') : gone(id);
	},

	// What a moderator takes away from everyone, and gives back.

	hide: (event) => turnPost(event, true),
	publish: (event) => turnPost(event, false),
	hideComment: (event) => turnComment(event, true),
	showComment: (event) => turnComment(event, false),

	removePhoto: async (event) => {
		const person = allowed(event, 'moderation');
		const { form, id } = await aboutComment(event);
		const photo = typed(form, 'photo');
		const outcome = await removePhoto(await database(), person, event.params.id, id, photo);
		return outcome === 'gone' ? gone(id) : answer(outcome, 'photo-removed');
	}
};
