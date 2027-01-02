import type { ArchivedEntry } from '../../archive.ts';

/** A made-up entry of the archive, as the file of the import has it. */
export const anEntry = (
	number: number,
	title: string,
	more: Partial<ArchivedEntry> = {}
): ArchivedEntry => ({
	number,
	title,
	body: '',
	column: 'backlog',
	priority: null,
	labels: [],
	epic: null,
	links: [],
	comments: [],
	at: '2026-10-05T12:00:00.000Z',
	...more
});
