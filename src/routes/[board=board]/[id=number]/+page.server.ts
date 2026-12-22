import { error } from '@sveltejs/kit';
import { readPost } from '#lib/server/board.ts';
import { database } from '#lib/server/db/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const post = await readPost(await database(), params.board, params.id);
	if (!post) error(404, 'No such post');
	return { board: params.board, post };
};
