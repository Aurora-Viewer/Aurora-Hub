import { tick } from 'svelte';
import type { SubmitFunction } from '$app/forms';
import { goto, refreshAll } from '$app/navigation';
import { feedAddress } from '#lib/address.ts';
import { writeFeedPlace, type FeedAnswer, type FeedPlace } from '#lib/feed.ts';

/** What is typed in a box and not sent. It stays when another box opens in its place. */
export interface Draft {
	text: string;
	about: string;
	pictures: number;
}
export type Drafts = Map<string, Draft>;

/** The page as it is, with nothing open any more. */
export const closed = (place: FeedPlace): FeedPlace => ({ ...place, open: undefined });

/** The address of a button of the wall. Without JavaScript, the page it leads to has nothing open. */
export function actionOf(name: string, place: FeedPlace): string {
	const text = writeFeedPlace(closed(place));
	return text ? `?/${name}&${text}` : `?/${name}`;
}

/** Shows the page like this, without a jump. */
export const show = (place: FeedPlace, refresh = false): Promise<void> =>
	goto(feedAddress(place), { replace: true, reset: false, refreshAll: refresh });

/** What was pressed is gone, or moved: the focus goes to what takes its place. */
export async function focusOn(id: string): Promise<void> {
	await tick();
	document.getElementById(id)?.focus();
}

/**
 * For a button that acts where it is: the page is brought up to date, then `did` gets how it went. With
 * `after`, what was open closes; without it, what someone is typing stays there.
 */
export function act(did: (answer: FeedAnswer) => unknown, after?: FeedPlace): SubmitFunction {
	return () =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const answer = result.type === 'error' ? { why: 'failed' as const } : result.data;
			await (after ? show(after, true) : refreshAll());
			await did(answer as FeedAnswer);
		};
}
