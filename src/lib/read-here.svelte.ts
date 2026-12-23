import { refreshAll } from '$app/navigation';
import type { BellLine } from './bell.ts';
import { tellRead } from './read.ts';

interface Here {
	bell: { rows: BellLine[] } | null | undefined;
	/** When the page was read. */
	now: Date;
	/** What the page is about. */
	kind: Exclude<BellLine['kind'], 'feed'>;
	/** Of their pull requests, there is one page for all. */
	id?: number;
}

/**
 * For a page about something that the bell talks about. When news comes while the page is open, the page
 * reads itself again. Its news is read once the page is there, and shows it: pointing at a link already
 * asks for the page.
 */
export function readHere(here: () => Here): void {
	let told = '';
	let fetched = '';
	$effect(() => {
		const { bell, now, kind, id } = here();
		const times = (bell?.rows ?? [])
			.filter((row) => row.unread && row.kind === kind && (id === undefined || row.id === id))
			.map((row) => row.at.getTime());
		if (times.length === 0) return;
		const newest = Math.max(...times);
		if (newest > now.getTime()) {
			// Once for each news: the clock of GitHub may be a little ahead.
			const news = `${kind} ${String(id)} ${String(newest)}`;
			if (fetched === news) return;
			fetched = news;
			void refreshAll();
			return;
		}
		const once = `${kind} ${String(id)} ${now.toISOString()}`;
		if (told === once) return;
		told = once;
		void tellRead({
			...(kind === 'pull'
				? { pulls: true }
				: { [kind === 'problem' || kind === 'idea' ? 'post' : kind]: id }),
			at: now
		});
	});
}
