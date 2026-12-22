import { tick } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import type { ResolvedPathname } from '$app/types';
import { postAddress, readHiding, readsEnglish, type Asked, type Hiding } from '#lib/address.ts';
import { readCommentsShown, type Kind } from '#lib/board.ts';

// The question a moderator answers before something is hidden. It is in the address, so that it works
// without JavaScript too.

interface PostId {
	id: number;
	kind: Kind;
}

/** What is asked about, on this page. */
export const readAsked = (): Hiding | undefined => readHiding(page.url.searchParams);

/** The page as it is, with that question, or without any. */
export function askAddress(post: PostId, asked?: Asked): ResolvedPathname {
	const { searchParams } = page.url;
	return postAddress(post, readCommentsShown(searchParams), asked, readsEnglish(searchParams));
}

/** It is done: the page is brought up to date, without its question. */
export const bring = (post: PostId): Promise<void> =>
	goto(askAddress(post), { replace: true, reset: false, refreshAll: true });

export async function focusOn(id: string): Promise<void> {
	await tick();
	document.getElementById(id)?.focus();
}

/** "Cancel". The link that asked for it, "hide-…", is back. */
export async function leave(post: PostId, hide: Hiding): Promise<void> {
	await goto(askAddress(post), { replace: true, reset: false });
	await focusOn(`hide-${String(hide)}`);
}
