import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { readCommentsShown, type Answer, type Done } from '#lib/board.ts';
import { readPost, setFollow, setVote } from '#lib/server/board.ts';
import {
	addComment,
	editComment,
	putCommentBack,
	readComment,
	readComments,
	removeComment
} from '#lib/server/comments.ts';
import { database } from '#lib/server/db/index.ts';
import { typed } from '#lib/form.ts';
import { signedIn } from '#lib/server/guard.ts';
import { readPictures } from '#lib/server/pictures.ts';
import { HourlyLimit } from '#lib/server/limit.ts';
import type { Actions, PageServerLoad } from './$types';

/** Comments one person writes. */
const written = new HourlyLimit(30);

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const db = await database();
	const viewer = locals.person?.id;
	const post = await readPost(db, params.board, params.id, viewer);
	if (!post) error(404, 'No such post');
	return {
		post,
		comments: await readComments(db, post.id, readCommentsShown(url.searchParams), viewer),
		now: new Date()
	};
};

const did = (done: Done): Answer => ({ done });

/** The comment an action is about. One that is nobody's is not found. */
async function aboutComment({ request }: RequestEvent) {
	const form = await request.formData();
	const id = Number(typed(form, 'id'));
	return { form, id: Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : 0 };
}

const gone = (id: number) => fail(404, { comment: id, why: 'gone' as const });

export const actions: Actions = {
	vote: async (event) => {
		const { id } = signedIn(event);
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
		const { id } = signedIn(event);
		const { board, id: postId } = event.params;
		const form = await event.request.formData();
		const text = typed(form, 'body');
		const pictures = await readPictures(form, id);
		if ('why' in pictures) return fail(400, { text, ...pictures });
		const read = readComment(text, pictures.added.length);
		if ('why' in read) return fail(400, { text, ...read });
		const wait = written.take(id);
		if (wait) return fail(429, { text, why: 'too-many' as const, ...wait });
		const db = await database();
		if (!(await addComment(db, board, postId, id, read.body, pictures.added))) {
			error(404, 'No such post');
		}
		return did('posted');
	},

	edit: async (event) => {
		const person = signedIn(event);
		const { form, id } = await aboutComment(event);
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
	}
};
