import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { writeSearch, type Board, type BoardSearch } from './board.ts';

/** The address of a list, with what is searched in it. */
export function boardAddress(board: Board, search: Partial<BoardSearch>): ResolvedPathname {
	return resolve(`${board}${writeSearch(search)}`);
}
