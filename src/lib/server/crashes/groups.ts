import { and, count, desc, eq, gte, sql, sum, type SQL } from 'drizzle-orm';
import {
	chartVersions,
	compareVersions,
	OUTCOMES,
	type AllCrashes,
	type Charts,
	type Common,
	type Count,
	type Counted,
	type CrashKind,
	type CrashLine,
	type CrashPlace,
	type CrashRow,
	type OpenCrash,
	type Share
} from '../../crashes.ts';
import { contains, searchWords } from '../board.ts';
import type { Database } from '../db/index.ts';
import { crash, crashCount, crashReport } from '../db/schema.ts';
import { readLinked } from '../feed.ts';
import { family } from '../moderation.ts';
import { eraseOldReports } from './arrive.ts';
import { asState, newest, readUndo } from './decide.ts';
import { readReport, showReport } from './report.ts';

// What the page of the crashes shows (docs/SPEC.md, section 7.7). The page has checked that whoever
// asks may see them.

const WEEK = 7 * 24 * 60 * 60 * 1000;
/** The versions one can choose. Anyone can send a report that names a made-up one. */
const MOST_CHOICES = 50;
const NEWEST = 5;
const MOST_COMMON = 6;

const reportsOf = sql<number>`sum(${crashCount.reports})::int`;

/** How many reports, of the version that is looked for or of all of them. */
const counted = (db: Database, version = '') =>
	db
		.select({
			crashId: crashCount.crashId,
			reports: (version
				? sql<number>`coalesce(sum(${crashCount.reports}) filter (where ${crashCount.name} = ${version}), 0)::int`
				: reportsOf
			).as('reports'),
			versions: sql<number>`count(*)::int`.as('versions')
		})
		.from(crashCount)
		.where(eq(crashCount.what, 'version'))
		.groupBy(crashCount.crashId)
		.as('counted');

/** The groups, with what was decided about each. */
function readRows(db: Database, wanted: SQL | undefined, rows: number, version?: string) {
	const reports = counted(db, version);
	const asked = db
		.select({
			id: crash.id,
			kind: crash.kind,
			place: crash.place,
			aiTitle: crash.aiTitle,
			firstAt: crash.firstAt,
			lastAt: crash.lastAt,
			reports: reports.reports,
			versions: reports.versions,
			title: sql<string | null>`title.text`,
			postId: sql<number | null>`link.post_id`,
			outcome: sql<string | null>`outcome.what`,
			outcomeText: sql<string | null>`outcome.text`
		})
		.from(crash)
		.innerJoin(reports, eq(reports.crashId, crash.id))
		.leftJoin(sql`${newest(['named'])} as title`, sql`title.crash_id = ${crash.id}`)
		.leftJoin(sql`${newest(['linked'])} as link`, sql`link.crash_id = ${crash.id}`)
		.leftJoin(sql`${newest(OUTCOMES)} as outcome`, sql`outcome.crash_id = ${crash.id}`)
		.where(and(gte(reports.reports, 1), wanted))
		.orderBy(desc(reports.reports), desc(crash.lastAt), desc(crash.id))
		.limit(rows);
	return asked;
}

type Found = Awaited<ReturnType<typeof readRows>>[number];

/** A person's title, or else the AI's. */
const nameOf = ({ kind, place, title, aiTitle }: Found) => ({
	kind,
	place,
	title: title ?? aiTitle,
	byAi: title === null && aiTitle !== null
});

/** What each kind of crash is called, in the language of whoever looks for one. */
export type KindNames = Record<CrashKind, string>;

/** Every word is in its title, in what it is or in where it was. */
function has(text: string, names: KindNames): SQL | undefined {
	const words = searchWords(text);
	if (words.length === 0) return undefined;
	const named = sql.join(
		Object.entries(names).map(([kind, name]) => sql`when ${kind} then ${name}`),
		sql` `
	);
	const all = sql`concat_ws(' ',
		coalesce(title.text, ${crash.aiTitle}), case ${crash.kind} ${named} end, ${crash.place},
		array_to_string(${crash.keys}, ' ')
	)`;
	return and(...words.map((word) => sql`${all} ilike ${contains(word)}`));
}

/** How many reports of each version, vendor and system: of one group, or of all. */
export async function readCharts(db: Database, crashId?: number): Promise<Charts> {
	const found = await db
		.select({ what: crashCount.what, name: crashCount.name, reports: reportsOf })
		.from(crashCount)
		.where(crashId === undefined ? undefined : eq(crashCount.crashId, crashId))
		.groupBy(crashCount.what, crashCount.name)
		.orderBy(desc(reportsOf), crashCount.name);
	const of = (what: Counted): Count[] =>
		found.filter((one) => one.what === what).map(({ name, reports }) => ({ name, reports }));
	return { version: chartVersions(of('version')), vendor: of('vendor'), system: of('system') };
}

async function readAll(db: Database, now: Date): Promise<AllCrashes> {
	const [[all], fresh, charts] = await Promise.all([
		db
			.select({
				reports: sum(crashCount.reports).mapWith(Number),
				groups: sql<number>`count(distinct ${crashCount.crashId})::int`
			})
			.from(crashCount)
			.where(eq(crashCount.what, 'version')),
		db.$count(crash, gte(crash.firstAt, new Date(now.getTime() - WEEK))),
		readCharts(db)
	]);
	return { reports: all?.reports ?? 0, groups: all?.groups ?? 0, fresh, charts };
}

/** The versions one can choose, the newest first. */
async function readVersions(db: Database, chosen: string): Promise<string[]> {
	const found = await db
		.select({ name: crashCount.name })
		.from(crashCount)
		.where(eq(crashCount.what, 'version'))
		.groupBy(crashCount.name)
		.orderBy(desc(reportsOf))
		.limit(MOST_CHOICES);
	const names = new Set([...found.map(({ name }) => name), ...(chosen ? [chosen] : [])]);
	return [...names].toSorted((a, b) => compareVersions(b, a));
}

/** What at least so many of a hundred of its reports have. */
export async function readShares(db: Database, crashId: number): Promise<Record<Common, Share[]>> {
	const reports = await db.$count(crashReport, eq(crashReport.crashId, crashId));
	// One report has everything in common with itself.
	if (reports < 2) return { settings: [], cards: [], drivers: [] };
	const read = async (name: SQL<string>, least: number) => {
		const from = db
			.select({ name: name.as('name') })
			.from(crashReport)
			.where(eq(crashReport.crashId, crashId))
			.as('said');
		const found = await db
			.select({ name: from.name, many: count() })
			.from(from)
			.where(sql`${from.name} is not null`)
			.groupBy(from.name)
			.orderBy(desc(count()), from.name)
			.limit(MOST_COMMON);
		return found
			.map(({ name, many }) => ({ name, percent: Math.round((many / reports) * 100) }))
			.filter(({ percent }) => percent >= least);
	};
	const [settings, cards, drivers] = await Promise.all([
		read(sql`unnest(${crashReport.settings})`, 50),
		read(sql`${crashReport.family}`, 20),
		read(sql`${crashReport.driver}`, 20)
	]);
	return { settings, cards, drivers };
}

async function readNewest(db: Database, crashId: number): Promise<OpenCrash['newest']> {
	const found = await db
		.select()
		.from(crashReport)
		.where(eq(crashReport.crashId, crashId))
		.orderBy(desc(crashReport.createdAt), desc(crashReport.id))
		.limit(NEWEST);
	return found.map(({ id, version, system, card, text, createdAt }) => {
		const report = readReport(text);
		const shown = report ? showReport(report) : { stack: '', details: '' };
		return { id, at: createdAt, version, system, card, ...shown };
	});
}

async function readOpen(
	db: Database,
	id: number,
	me: string,
	now: Date
): Promise<OpenCrash | undefined> {
	const [found] = await db
		.select({ says: crash.aiSays, keys: crash.keys, whole: crash.whole })
		.from(crash)
		.where(eq(crash.id, id));
	if (!found) return undefined;
	const [charts, common, reports, undo] = await Promise.all([
		readCharts(db, id),
		readShares(db, id),
		readNewest(db, id),
		readUndo(db, id, me, now)
	]);
	return { id, ...found, charts, common, newest: reports, undo };
}

/** Everything the page shows. */
export async function readCrashes(
	db: Database,
	me: string,
	{ text, version, rows: shown, group }: CrashPlace,
	names: KindNames,
	now = new Date()
) {
	await eraseOldReports(db, now);
	const [all, versions, found, open] = await Promise.all([
		readAll(db, now),
		readVersions(db, version),
		readRows(db, has(text, names), shown + 1, version),
		group === undefined ? undefined : readOpen(db, group, me, now)
	]);
	const rows = found.slice(0, shown);
	// One that a link opened comes first when the list does not have it.
	const away = open && !rows.some(({ id }) => id === open.id);
	const listed = away ? [...(await readRows(db, eq(crash.id, open.id), 1)), ...rows] : rows;
	const linked = await readLinked(
		db,
		listed.flatMap(({ postId }) => postId ?? [])
	);
	return {
		all,
		versions,
		more: found.length > shown,
		open,
		rows: listed.map((row): CrashRow => ({
			id: row.id,
			...nameOf(row),
			reports: row.reports,
			versions: row.versions,
			firstAt: row.firstAt,
			lastAt: row.lastAt,
			state: asState(row.outcome, row.outcomeText),
			linked: row.postId === null ? undefined : linked.get(row.postId)
		}))
	};
}

/** The crashes that a problem is about, or that one merged into it was. */
export async function readCrashesOf(db: Database, postId: number): Promise<CrashLine[]> {
	const found = await readRows(db, sql`link.post_id in ${family(postId)}`, MOST_COMMON);
	return found.map((row) => ({ id: row.id, reports: row.reports, ...nameOf(row) }));
}
