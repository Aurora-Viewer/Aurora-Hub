import { error } from '@sveltejs/kit';
import { readPost, setVote } from '#lib/server/board.ts';
import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const post = await readPost(await database(), params.board, params.id, locals.person?.id);
	if (!post) error(404, 'No such post');
	return { board: params.board, post };
};

export const actions: Actions = {
	vote: async (event) => {
		const { id } = signedIn(event);
		const { board, id: postId } = event.params;
		const wanted = (await event.request.formData()).get('wanted') === 'yes';
		if (!(await setVote(await database(), board, postId, id, wanted))) error(404, 'No such post');
	}
};
