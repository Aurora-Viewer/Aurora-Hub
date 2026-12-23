import { fail, redirect } from '@sveltejs/kit';
import { blogPostAddress, readPostNumber } from '#lib/address.ts';
import { readBlogSearch } from '#lib/blog.ts';
import { MOST_ROWS } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import {
	addBlogPost,
	putBlogPostBack,
	readBlogList,
	readRemovedBlogPost
} from '#lib/server/blog/posts.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'blog');
	const params = event.url.searchParams;
	const search = readBlogSearch(params);
	const removed = readPostNumber(params.get('removed') ?? '');
	const now = new Date();
	const db = await database();
	const [found, gone] = await Promise.all([
		readBlogList(db, search, now),
		removed ? readRemovedBlogPost(db, person.id, removed, now) : undefined
	]);
	return {
		search,
		rows: found.rows,
		total: found.total,
		more: found.more && search.rows < MOST_ROWS,
		removed: gone,
		now
	};
};

export const actions: Actions = {
	/** An empty draft, and its page. */
	add: async (event) => {
		const person = allowed(event, 'blog');
		redirect(303, blogPostAddress(await addBlogPost(await database(), person)));
	},

	/** Undo, for one that was deleted. */
	putBack: async (event) => {
		const person = allowed(event, 'blog');
		const id = readPostNumber(typed(await event.request.formData(), 'post')) ?? 0;
		if (!(await putBlogPostBack(await database(), person, id))) return fail(409, { late: true });
		redirect(303, blogPostAddress(id));
	}
};
