import { error, fail, redirect } from '@sveltejs/kit';
import { readTitle } from '#lib/address.ts';
import { hasPost } from '#lib/server/board.ts';
import { database } from '#lib/server/db/index.ts';
import { typed } from '#lib/form.ts';
import { signedIn } from '#lib/server/guard.ts';
import { HourlyLimit } from '#lib/server/limit.ts';
import { readPictures } from '#lib/server/pictures.ts';
import { correctPost, readCorrectable, readDetails } from '#lib/server/posting.ts';
import { readStop } from '#lib/server/settings.ts';
import { kindOf } from '#lib/board.ts';
import type { Actions, PageServerLoad } from './$types';

// Where the author of a post changes it, for as long as it is "New" (docs/SPEC.md, 5.2).

/** Changes of one person. The AI looks at the post again after each one. */
const changed = new HourlyLimit(10);

export const load: PageServerLoad = async (event) => {
	const person = signedIn(event);
	const { board, id } = event.params;
	const db = await database();
	const [post, stopped] = await Promise.all([
		readCorrectable(db, board, id, person.id),
		readStop(db, person)
	]);
	// The page of the post says how far it is, or why nobody writes for now.
	if (!post || stopped) {
		if (!post && !(await hasPost(db, board, id))) error(404, 'No such post');
		redirect(303, `/${board}/${String(id)}`);
	}
	return { post: { id, kind: kindOf(board), ...post } };
};

export const actions: Actions = {
	default: async (event) => {
		const person = signedIn(event);
		const { board, id } = event.params;
		const form = await event.request.formData();
		const sent = {
			title: typed(form, 'title'),
			body: typed(form, 'body'),
			steps: typed(form, 'steps'),
			viewer: typed(form, 'viewer'),
			why: typed(form, 'why')
		};
		const refuse = <T extends object>(status: number, reason: T) =>
			fail(status, { sent, ...reason });
		const title = readTitle(sent.title);
		if (!title) return refuse(400, { wrong: { field: 'title', why: 'empty' } as const });
		const details = readDetails(form, kindOf(board));
		if ('field' in details) return refuse(400, { wrong: details });

		const db = await database();
		const stopped = await readStop(db, person);
		if (stopped) return refuse(403, { stopped });
		const pictures = await readPictures(form, person.id);
		if ('why' in pictures) {
			if (pictures.why === 'too-many') return refuse(429, { wait: pictures });
			return refuse(400, { pictures });
		}
		const wait = changed.take(person.id);
		if (wait) return refuse(429, { wait });
		if (!(await correctPost(db, board, id, person.id, { title, ...details }, pictures))) {
			return refuse(409, { late: true });
		}
		redirect(303, `/${board}/${String(id)}`);
	}
};
