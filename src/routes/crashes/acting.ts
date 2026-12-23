import { tick } from 'svelte';
import type { SubmitFunction } from '$app/forms';
import { goto, refreshAll } from '$app/navigation';
import { crashesAddress } from '#lib/address.ts';
import { writeCrashPlace, type CrashAnswer, type CrashPlace } from '#lib/crashes.ts';

/** The page as it is, with nothing asked any more. */
export const quiet = (place: CrashPlace): CrashPlace => ({ ...place, ask: undefined });

/** The address of a button. Without JavaScript, the page it leads to asks nothing. */
export const actionOf = (name: string, place: CrashPlace): string =>
	`?/${name}&${writeCrashPlace(quiet(place))}`;

/** Shows the page like this, without a jump. */
export const show = (place: CrashPlace, refresh = false): Promise<void> =>
	goto(crashesAddress(place), { replace: true, reset: false, refreshAll: refresh });

/** What was pressed is gone: the focus goes to the first of these that is there. */
export async function focusOn(...ids: string[]): Promise<void> {
	await tick();
	const found = ids.map((id) => document.getElementById(id));
	found.find((one) => one)?.focus();
}

/**
 * For a button of a group: the page is brought up to date, then `did` gets how it went. What was
 * refused stays in its box.
 */
export const act =
	(place: CrashPlace, did: (answer: CrashAnswer) => unknown): SubmitFunction =>
	() =>
	async ({ result, update }) => {
		if (result.type === 'redirect') return update();
		const answer: CrashAnswer =
			result.type === 'error'
				? { id: place.group ?? 0, why: 'failed' }
				: (result.data as CrashAnswer);
		if (!('ask' in answer)) await (place.ask ? show(quiet(place), true) : refreshAll());
		await did(answer);
	};
