import {
	ARCHIVED_COLUMNS,
	callEntry,
	type ArchivedEntry,
	type ArchiveRow,
	type ArchiveSearch
} from '../../archive.ts';
import { LONGEST_SEARCH } from '../../board.ts';
import { readArchive, readArchivePart, readEntry, readWhole, takeOut } from '../archive.ts';
import { Refused } from './refused.ts';
import { entryAt } from './shapes.ts';
import { GO_THROUGH, MOST_AT_ONCE } from './takes.ts';
import { tool } from './tool.ts';

// The old task list of the team, for who manages tasks. It has the only thing an agent can remove: an
// entry that it finished (docs/SPEC.md, 7.4 and 11).

const ENTRY = { is: 'number', needed: true, about: 'Its number: 5690 for AV-5690.' } as const;

const showRow = (site: string, one: ArchiveRow) => ({
	number: one.number,
	name: callEntry(one.number),
	title: one.title,
	column: one.column,
	priority: one.priority ?? undefined,
	labels: one.labels,
	epic: one.epic ?? undefined,
	address: entryAt(site, one.number)
});
const showTexts = ({ body, at, links, comments }: ArchivedEntry) => ({
	text: body,
	writtenAt: at,
	links,
	comments: comments.map((one) => ({ at: one.at, text: one.body }))
});

const never = (number: number) =>
	new Refused(404, `There is no ${callEntry(number)} in the archive.`);
const isDone = (number: number) =>
	new Refused(409, `${callEntry(number)} is done: it left the archive.`);

/** What the address of the page says for the same choice. */
function readOnly(chosen: Partial<Record<'column' | 'label' | 'epic', string>>): string {
	const [first, second] = Object.entries(chosen).filter(([, name]) => name);
	if (second) throw new Refused(400, 'Give one of "column", "label" and "epic", not several.');
	return first ? first.join(':') : '';
}

const listArchive = tool({
	name: 'list_archive',
	title: 'Look in the archive of old tasks',
	about:
		'What was left to do in the former task list of the team. Nobody changes it: an entry only leaves, once it is done. The most urgent come first. Look here before you write a new task, and name the entry in it, like AV-5690. With "after", it gives all of it, part by part.',
	method: 'GET',
	path: '/archive',
	takes: {
		text: {
			is: 'text',
			most: LONGEST_SEARCH,
			about: 'Words of the title or the text, or a number like AV-5690.'
		},
		column: { is: 'choice', of: ARCHIVED_COLUMNS, about: 'Only those that were there.' },
		label: { is: 'text', most: 100, about: 'Only those with this label.' },
		epic: { is: 'text', most: 300, about: 'Only those of the epic with this title.' },
		rows: { is: 'number', most: MOST_AT_ONCE, about: 'How many, 50 without it.' },
		...GO_THROUGH
	},
	right: 'tasks',
	run: async (
		{ db, site },
		{ text = '', column, label, epic, rows = 50, after, texts = false }
	) => {
		const search: ArchiveSearch = { text, only: readOnly({ column, label, epic }), rows };
		const show = (one: ArchivedEntry) => ({
			...showRow(site, one),
			...(texts && showTexts(one))
		});
		if (after !== undefined) {
			const { entries, found, next } = await readArchivePart(db, { ...search, after });
			return { found, entries: entries.map(show), next };
		}
		const { rows: first, found } = await readArchive(db, search);
		if (!texts) return { found, entries: first.map((one) => showRow(site, one)) };
		const whole = await readWhole(
			db,
			first.map((one) => one.number)
		);
		return { found, entries: whole.map(show) };
	}
});

const readArchived = tool({
	name: 'read_archived',
	title: 'Read an old task',
	about: 'One entry of the archive with its text, what was said about it and what it is linked to.',
	method: 'GET',
	path: '/archive/{entry}',
	takes: { entry: ENTRY },
	right: 'tasks',
	run: async ({ db, site }, { entry: number }) => {
		const found = await readEntry(db, number);
		if (found.is === 'never') throw never(number);
		if (found.is === 'done') throw isDone(number);
		const { entry } = found;
		return {
			...showRow(site, entry),
			text: entry.typed,
			writtenAt: entry.at,
			comments: entry.comments.map(({ at, typed }) => ({ at, text: typed })),
			links: entry.links.map(({ number: link, title, done }) => {
				if (done) return { number: link, done };
				// It never came: it was done or cancelled there, or it is somewhere else.
				return title === undefined ? { number: link, inArchive: false } : { number: link, title };
			})
		};
	}
});

const finishArchived = tool({
	name: 'finish_archived',
	title: 'Take an old task out, once it is done',
	about:
		'Takes an entry out of the archive of old tasks, once the work is finished. Not when a part is left, nor when it still waits for a check on the grid that no person did. Its words are erased after an hour.',
	method: 'POST',
	path: '/archive/{entry}/done',
	takes: { entry: ENTRY },
	writes: true,
	removes: true,
	right: 'tasks',
	run: async ({ db, agent: { person }, now }, { entry: number }) => {
		const went = await takeOut(db, person, number, now);
		if (went === 'never') throw never(number);
		if (went === 'already') throw isDone(number);
		return {
			done: 'taken out',
			name: callEntry(number),
			undo: 'The person you work for can put it back for an hour, in the Archive.'
		};
	}
});

export const archiveTools = [listArchive, readArchived, finishArchived];
