import { error, fail } from '@sveltejs/kit';
import { readFeedPlace, type FeedDone, type Open } from '#lib/feed.ts';
import { typed } from '#lib/form.ts';
import { leads } from '#lib/roles.ts';
import { readComment } from '#lib/server/comments.ts';
import { database } from '#lib/server/db/index.ts';
import {
	addFeedComment,
	addFeedPost,
	editFeedComment,
	editFeedPost,
	putBackInFeed,
	readFeed,
	readFeedPost,
	removeFromFeed,
	setLike,
	setPinned,
	type Written
} from '#lib/server/feed.ts';
import { inTeam } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad } from './$types';

// The wall of the team (docs/SPEC.md, section 7.10): never for anyone else.

export const load: PageServerLoad = async (event) => {
	const person = inTeam(event);
	// Before anything is read: what comes meanwhile is still news.
	const now = new Date();
	const place = readFeedPlace(event.url.searchParams);
	return { ...(await readFeed(await database(), person, place, now)), place, now };
};

/** The number that a form sends. None that the database has is 0. */
function readId(form: FormData, field = 'id'): number {
	const text = typed(form, field);
	return /^[1-9][0-9]{0,8}$/.test(text) ? Number(text) : 0;
}

/** Someone else was faster, or it is not theirs to change. */
const answer = (went: boolean, done: FeedDone, id: number) =>
	went ? { done, id } : fail(409, { why: 'gone' as const });

const wantsIt = (form: FormData) => typed(form, 'wanted') === 'yes';
const readWhat = (form: FormData): Written =>
	typed(form, 'what') === 'comment' ? 'comment' : 'post';

export const actions: Actions = {
	post: async (event) => {
		const { id: me } = inTeam(event);
		const db = await database();
		const read = await readFeedPost(db, await event.request.formData(), me);
		const open: Open = { what: 'new' };
		if ('why' in read) return fail(400, { ...read, open });
		return answer(true, 'posted', await addFeedPost(db, me, read, read.pictures.added));
	},

	edit: async (event) => {
		const { id: me } = inTeam(event);
		const db = await database();
		const form = await event.request.formData();
		const id = readId(form);
		const read = await readFeedPost(db, form, me);
		const open: Open = { what: 'edit', id };
		if ('why' in read) return fail(400, { ...read, open });
		return answer(await editFeedPost(db, me, id, read, read.pictures), 'saved', id);
	},

	comment: async (event) => {
		const { id: me } = inTeam(event);
		const form = await event.request.formData();
		const id = readId(form);
		const text = typed(form, 'body');
		const read = readComment(text);
		const open: Open = { what: 'comment', id };
		if ('why' in read) return fail(400, { ...read, text, open });
		return answer(await addFeedComment(await database(), me, id, read.body), 'commented', id);
	},

	editComment: async (event) => {
		const { id: me } = inTeam(event);
		const form = await event.request.formData();
		const id = readId(form);
		const text = typed(form, 'body');
		const read = readComment(text);
		const open: Open = { what: 'edit-comment', id };
		if ('why' in read) return fail(400, { ...read, text, open });
		return answer(await editFeedComment(await database(), me, id, read.body), 'saved', id);
	},

	remove: async (event) => {
		const person = inTeam(event);
		const form = await event.request.formData();
		const id = readId(form);
		const went = await removeFromFeed(await database(), person, readWhat(form), id);
		return answer(went, 'removed', id);
	},

	undo: async (event) => {
		const { id: me } = inTeam(event);
		const form = await event.request.formData();
		const id = readId(form);
		return answer(await putBackInFeed(await database(), me, readWhat(form), id), 'back', id);
	},

	like: async (event) => {
		const { id: me } = inTeam(event);
		const form = await event.request.formData();
		const id = readId(form);
		const wanted = wantsIt(form);
		const went = await setLike(await database(), me, id, wanted);
		return answer(went, wanted ? 'liked' : 'unliked', id);
	},

	pin: async (event) => {
		const { role } = inTeam(event);
		if (!leads(role)) error(403, 'Not theirs to pin');
		const form = await event.request.formData();
		const id = readId(form);
		const wanted = wantsIt(form);
		const went = await setPinned(await database(), id, wanted);
		return answer(went, wanted ? 'pinned' : 'unpinned', id);
	}
};
