import { kindOf, readSearch } from '#lib/board.ts';
import { readBoard } from '#lib/server/board.ts';
import { database } from '#lib/server/db/index.ts';
import { findClosest } from '#lib/server/similar.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const search = readSearch(url.searchParams);
	const db = await database();
	const found = await readBoard(db, params.board, search, locals.person?.id);
	// Nothing has it all, fixed or not: what comes near is better than an empty page.
	const isLost = found.asked && found.total === 0 && found.notFixedYet === 0;
	return {
		board: params.board,
		search,
		...found,
		closest: isLost
			? await findClosest(db, kindOf(params.board), search.text, locals.person?.id)
			: []
	};
};
