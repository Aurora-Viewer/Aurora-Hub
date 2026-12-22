import { readSearch } from '#lib/board.ts';
import { readBoard } from '#lib/server/board.ts';
import { database } from '#lib/server/db/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const search = readSearch(url.searchParams);
	return {
		board: params.board,
		search,
		...(await readBoard(await database(), params.board, search, locals.person?.id))
	};
};
