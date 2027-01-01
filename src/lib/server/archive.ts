import {
	and,
	asc,
	desc,
	eq,
	gt,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lte,
	ne,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import {
	ARCHIVED_COLUMNS,
	readArchiveOnly,
	readEntryNumber,
	type ArchivedColumn,
	type ArchivedEntry,
	type ArchiveFound,
	type ArchiveRow,
	type ArchiveSearch,
	type TakenOut
} from '../archive.ts';
import { UNDO_LASTS } from '../progress.ts';
import { PRIORITIES } from '../tasks.ts';
import { readWritten } from '../writing/written.ts';
import { keepChange } from './activity.ts';
import { contains, searchWords } from './board.ts';
import type { Database } from './db/index.ts';
import { archivedTask, change } from './db/schema.ts';
import { keepCount } from './import/parts.ts';
import type { Doer } from './sign-in/sessions.ts';

// The old task list of the team (docs/SPEC.md, 7.4): all that reads it and takes entries out is here. Only
// who has the right "Manage tasks" gets anything of it: the pages and the tools ask first.

/** Nobody took it out. */
const isThere = isNull(archivedTask.removedAt);
/** The last moment of what can still be put back. */
const hourAgo = (now: Date) => new Date(now.getTime() - UNDO_LASTS);

const inList = {
	number: archivedTask.number,
	title: archivedTask.title,
	column: archivedTask.column,
	priority: archivedTask.priority,
	labels: archivedTask.labels,
	epic: archivedTask.epic
};

/** What a search and the menu beside it leave. */
function matching({ text, only }: Pick<ArchiveSearch, 'text' | 'only'>): SQL | undefined {
	const kept = readArchiveOnly(only);
	const chosen = () => {
		if (!kept) return undefined;
		if ('column' in kept) return eq(archivedTask.column, kept.column);
		if ('epic' in kept) return eq(archivedTask.epic, kept.epic);
		return sql`${archivedTask.labels} @> array[${kept.label}]::text[]`;
	};
	const number = readEntryNumber(text);
	const said = and(
		...searchWords(text).map((word) =>
			or(ilike(archivedTask.title, contains(word)), ilike(archivedTask.body, contains(word)))
		)
	);
	return and(
		isThere,
		chosen(),
		number === undefined ? said : or(eq(archivedTask.number, number), said)
	);
}

/** Brings entries, and says what became of each. One that came before stays as it is, or stays away. */
export async function bringEntries(
	db: Database,
	by: Doer,
	entries: ArchivedEntry[],
	now = new Date()
): Promise<('new' | 'same')[]> {
	if (entries.length === 0) return [];
	return db.transaction(async (step) => {
		const made = await step
			.insert(archivedTask)
			.values(entries.map(({ at, ...one }) => ({ ...one, writtenAt: new Date(at) })))
			.onConflictDoNothing()
			.returning({ number: archivedTask.number });
		await keepCount(step, by, 'archived', { count: made.length }, now);
		const added = new Set(made.map(({ number }) => number));
		return entries.map(({ number }) => (added.has(number) ? 'new' : 'same'));
	});
}

/** The list: the one whose number was typed, then the most urgent, then the newest. */
export async function readArchive(
	db: Database,
	search: ArchiveSearch
): Promise<{ rows: ArchiveRow[]; found: number; left: number; more: boolean }> {
	const where = matching(search);
	const number = readEntryNumber(search.text);
	const [rows, found, left] = await Promise.all([
		db
			.select(inList)
			.from(archivedTask)
			.where(where)
			.orderBy(
				...(number === undefined ? [] : [desc(eq(archivedTask.number, number))]),
				desc(
					sql`coalesce(array_position(array[${sql.join(
						PRIORITIES.map((one) => sql`${one}`),
						sql`, `
					)}]::text[], ${archivedTask.priority}), 0)`
				),
				desc(archivedTask.number)
			)
			.limit(search.rows),
		db.$count(archivedTask, where),
		db.$count(archivedTask, isThere)
	]);
	return { rows, found, left, more: found > rows.length };
}

/** As the file of the import had it. */
function asEntry(one: typeof archivedTask.$inferSelect): ArchivedEntry {
	const { number, title, body, column, priority, labels, epic, links, comments, writtenAt } = one;
	const at = writtenAt.toISOString();
	return { number, title, body, column, priority, labels, epic, links, comments, at };
}

/** These entries with all they have, in the same order. */
export async function readWhole(db: Database, numbers: number[]): Promise<ArchivedEntry[]> {
	if (numbers.length === 0) return [];
	const read = await db
		.select()
		.from(archivedTask)
		.where(and(isThere, inArray(archivedTask.number, numbers)));
	const found = new Map(read.map((one) => [one.number, asEntry(one)]));
	return numbers.flatMap((number) => found.get(number) ?? []);
}

/** Whole entries from the lowest number up, for who goes through all of them. "next" is where to go on. */
export async function readArchivePart(
	db: Database,
	{ after, rows, ...search }: Pick<ArchiveSearch, 'text' | 'only' | 'rows'> & { after: number }
): Promise<{ entries: ArchivedEntry[]; next: number | undefined; found: number }> {
	const where = matching(search);
	const [read, found] = await Promise.all([
		db
			.select()
			.from(archivedTask)
			.where(and(where, gt(archivedTask.number, after)))
			.orderBy(asc(archivedTask.number))
			// One more says whether there is another part.
			.limit(rows + 1),
		db.$count(archivedTask, where)
	]);
	const entries = read.slice(0, rows).map(asEntry);
	return { entries, next: read.length > rows ? entries.at(-1)?.number : undefined, found };
}

/** What the archive can be sorted out by: only what would show something. */
export async function readArchiveMenu(
	db: Database
): Promise<{ columns: ArchivedColumn[]; labels: string[]; epics: string[] }> {
	const [columns, labels, epics] = await Promise.all([
		db.selectDistinct({ column: archivedTask.column }).from(archivedTask).where(isThere),
		db
			.selectDistinct({ label: sql<string>`unnest(${archivedTask.labels})` })
			.from(archivedTask)
			.where(isThere),
		db
			.selectDistinct({ epic: archivedTask.epic })
			.from(archivedTask)
			.where(and(isThere, isNotNull(archivedTask.epic)))
	]);
	const byName = (a: string, b: string) => a.localeCompare(b, 'en');
	return {
		columns: ARCHIVED_COLUMNS.filter((one) => columns.some(({ column }) => column === one)),
		labels: labels.map(({ label }) => label).sort(byName),
		epics: epics.flatMap(({ epic }) => epic ?? []).sort(byName)
	};
}

/** The page of an entry, or what became of it. */
export async function readEntry(db: Database, number: number): Promise<ArchiveFound> {
	const [one] = await db.select().from(archivedTask).where(eq(archivedTask.number, number));
	if (!one) return { is: 'never' };
	if (one.removedAt) return { is: 'done', at: one.removedAt };
	const there = one.links.length
		? await db
				.select({ number: archivedTask.number, title: archivedTask.title })
				.from(archivedTask)
				.where(and(isThere, inArray(archivedTask.number, one.links)))
		: [];
	const titles = new Map(there.map((each) => [each.number, each.title]));
	const { title, body, column, priority, labels, epic, links, comments, writtenAt } = one;
	return {
		is: 'there',
		entry: {
			number,
			title,
			column,
			priority,
			labels,
			epic,
			written: readWritten(body),
			typed: body,
			at: writtenAt,
			comments: comments.map((said) => ({
				at: new Date(said.at),
				written: readWritten(said.body),
				typed: said.body
			})),
			links: links.map((link) => ({ number: link, title: titles.get(link) }))
		}
	};
}

/** "It's done": nobody finds it any more. Only the first one who says so did it. */
export async function takeOut(
	db: Database,
	by: Doer,
	number: number,
	now = new Date()
): Promise<'done' | 'already' | 'never'> {
	return db.transaction(async (step) => {
		const [gone] = await step
			.update(archivedTask)
			.set({ removedAt: now, removedBy: by.id, via: by.via ?? null })
			.where(and(eq(archivedTask.number, number), isThere))
			.returning({ title: archivedTask.title });
		if (!gone) {
			const came = await step.$count(archivedTask, eq(archivedTask.number, number));
			return came ? 'already' : 'never';
		}
		const made = { name: gone.title, before: String(number), after: 'removed' };
		await keepChange(step, by, { what: 'archive', ...made }, now);
		return 'done';
	});
}

/** What this person took out a moment ago, or their agent. */
const justTakenOut = (me: string, now: Date) =>
	and(eq(archivedTask.removedBy, me), gt(archivedTask.removedAt, hourAgo(now)));

/** Undo. False when it is too late, or when someone else took it out. */
export async function putBack(
	db: Database,
	by: { id: string },
	number: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const back = await step
			.update(archivedTask)
			.set({ removedAt: null, removedBy: null, via: null })
			.where(and(eq(archivedTask.number, number), justTakenOut(by.id, now)))
			.returning({ number: archivedTask.number });
		if (back.length === 0) return false;
		// The log keeps its line, and says that it is back.
		await step
			.update(change)
			.set({ after: 'back' })
			.where(
				and(
					eq(change.what, 'archive'),
					eq(change.before, String(number)),
					eq(change.after, 'removed')
				)
			);
		return true;
	});
}

/** The last one first. */
export async function readTakenOut(
	db: Database,
	me: string,
	now = new Date()
): Promise<TakenOut[]> {
	const found = await db
		.select({
			number: archivedTask.number,
			title: archivedTask.title,
			at: archivedTask.removedAt,
			via: archivedTask.via
		})
		.from(archivedTask)
		.where(justTakenOut(me, now))
		.orderBy(desc(archivedTask.removedAt), desc(archivedTask.number));
	return found.flatMap(({ at, ...one }) => (at ? [{ ...one, at }] : []));
}

/** Once the hour is over, its words go. Its number stays, to say that it is done. */
export async function eraseTakenOut(db: Database, now: Date): Promise<void> {
	await db
		.update(archivedTask)
		.set({ title: '', body: '', labels: [], epic: null, links: [], comments: [] })
		.where(and(lte(archivedTask.removedAt, hourAgo(now)), ne(archivedTask.title, '')));
}
