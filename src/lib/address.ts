import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { BOARDS, boardOf, writeSearch, type Board, type BoardSearch, type Kind } from './board.ts';

/** The address of a list, with what is searched in it. */
export function boardAddress(board: Board, search: Partial<BoardSearch>): ResolvedPathname {
	return resolve(`${board}${writeSearch(search)}`);
}

interface PostId {
	id: number;
	kind: Kind;
}

/** The page of a post, with that many comments. */
export function postAddress(post: PostId, comments?: number): ResolvedPathname {
	const more = comments ? (`?comments=${String(comments)}` as const) : '';
	return resolve(`${boardOf(post.kind)}/${String(post.id)}${more}`);
}

/** The same page, for someone who signs in and comes back. */
export function signInFor(post: PostId, why: Reason): ResolvedPathname {
	// Not postAddress: on the server, an address starts from the page that shows it.
	return signInAddress(`/${boardOf(post.kind)}/${String(post.id)}`, why);
}

/** What a visitor pressed on a post. The first two are done for them once they are signed in. */
export const REASONS = ['vote', 'follow', 'comment'] as const;
export type Reason = (typeof REASONS)[number];

/** Sign in, then come back to this page. */
export function signInAddress(from: string, why?: Reason): ResolvedPathname {
	const params = new URLSearchParams();
	if (from !== '/') params.set('to', from);
	if (why) params.set('why', why);
	const text = params.toString();
	return resolve(text ? `/sign-in?${text}` : '/sign-in');
}

export function readReason(why: string | null): Reason | undefined {
	return REASONS.find((known) => known === why);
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
