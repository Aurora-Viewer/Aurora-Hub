import type { SubmitFunction } from '$app/forms';
import { refreshAll } from '$app/navigation';
import type { Answer } from './board.ts';

/** What the action of a post's page answered: src/routes/[board=board]/[id=number]. */
export function readAnswer(data: Record<string, unknown> | undefined): Answer | undefined {
	return data as Answer | undefined;
}

/**
 * For a button that acts where the person is: the page is brought up to date and the focus does
 * not move. `then` gets what the action did. `bring` is for a page that has its own way.
 */
export function stay(
	then?: (answer: Answer | undefined) => void,
	bring: () => Promise<void> = refreshAll
): SubmitFunction {
	return () =>
		async ({ result, update }) => {
			if (result.type !== 'success') {
				await update();
				// What it was about is gone, so it leaves the page.
				if (result.type === 'failure') await refreshAll();
				return;
			}
			await bring();
			then?.(readAnswer(result.data));
		};
}
