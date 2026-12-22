import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { BOARDS, writeSearch, type Board, type BoardSearch } from './board.ts';

/** The address of a list, with what is searched in it. */
export function boardAddress(board: Board, search: Partial<BoardSearch>): ResolvedPathname {
	return resolve(`${board}${writeSearch(search)}`);
}

/** Sign in, then come back to this page. `vote` when it is to say "Me too" or "I want this". */
export function signInAddress(from: string, vote = false): ResolvedPathname {
	const params = new URLSearchParams();
	if (from !== '/') params.set('to', from);
	if (vote) params.set('why', 'vote');
	const text = params.toString();
	return resolve(text ? `/sign-in?${text}` : '/sign-in');
}

/** The page to come back to, when it is one of the hub: a link must not send people elsewhere. */
export function readReturn(to: string | null, origin: string): string {
	const back = to?.startsWith('/') ? URL.parse(to, origin) : null;
	if (!back || back.origin !== origin || /^\/sign-(in|out)\b/.test(back.pathname)) return '/';
	return back.pathname + back.search;
}

/** The post whose page this is. */
export function readPostAddress(path: string): { board: Board; id: number } | undefined {
	const [, name, id] = /^\/([a-z]+)\/([1-9][0-9]{0,8})$/.exec(path) ?? [];
	const board = BOARDS.find((one) => one === name);
	return board && { board, id: Number(id) };
}
