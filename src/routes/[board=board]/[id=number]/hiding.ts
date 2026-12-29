import { tick } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import type { ResolvedPathname } from '$app/types';
import { postAddress, readHiding, readsEnglish, type Asked, type Hiding } from '#lib/address.ts';
import { readCommentsShown, type Kind } from '#lib/board.ts';

// The question a moderator answers before something is hidden, and what someone reports. They are in the
// address, so that they work without JavaScript too.

interface PostId {
	id: number;
	kind: Kind;
}

/** What is asked about, on this page. */
export const readAsked = (what: 'hide' | 'report' = 'hide'): Hiding | undefined =>
	readHiding(page.url.searchParams, what);

/** The page as it is, with that question, or without any. */
export function askAddress(post: PostId, asked?: Asked): ResolvedPathname {
	const { searchParams } = page.url;
	return postAddress(post, readCommentsShown(searchParams), asked, readsEnglish(searchParams));
}

/** It is done: the page is brought up to date, without its question. */
export const bring = (post: PostId): Promise<void> =>
	goto(askAddress(post), { replace: true, reset: false, refreshAll: true });

/** To what is in a closed menu, or in a folded part: to what opens it. */
export function reach(what: HTMLElement | null | undefined): boolean {
	const places = [
		what,
		what?.closest('details')?.querySelector('summary'),
		what?.closest('section')?.querySelector<HTMLElement>('h2 button')
	];
	const seen = places.find((place) => place?.checkVisibility());
	seen?.focus();
	return seen !== undefined;
}

export async function focusOn(id: string): Promise<void> {
	await tick();
	reach(document.getElementById(id));
}

/** "Cancel". The link that asked for it, "hide-…" or "report-…", is back. */
export async function leave(
	post: PostId,
	about: Hiding,
	what: 'hide' | 'report' = 'hide'
): Promise<void> {
	await goto(askAddress(post), { replace: true, reset: false });
	await focusOn(`${what}-${String(about)}`);
}
