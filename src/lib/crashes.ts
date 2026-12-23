import { LONGEST_SEARCH, readRowsShown, readTyped, ROWS_PER_PAGE } from './board.ts';
import type { LinkedPost } from './feed.ts';

// The crashes of the viewer (docs/SPEC.md, section 7.7), shared by their page and the server.

/** What the viewer saw. What happened is for the team to find out. */
export const CRASH_KINDS = [
	'panic',
	'exception',
	'signal',
	'memory',
	'freeze',
	'gpu-stall',
	'gpu-lost',
	'shutdown',
	'window-refused',
	'start-failed'
] as const;
export type CrashKind = (typeof CRASH_KINDS)[number];

/** What crashes are counted by, for as long as their group is there. */
export const COUNTED = ['version', 'vendor', 'system'] as const;
export type Counted = (typeof COUNTED)[number];
/** `other`, `others` and `unknown` are words of the page, the rest are names. */
export interface Count {
	name: string;
	reports: number;
}
export type Charts = Record<Counted, Count[]>;
/** The versions that a chart has room for. The others are together under them. */
export const MOST_VERSIONS = 6;

/**
 * What is said about a group: its title, the problem it is about, and where it stands. Only the hub
 * says "back": a report came from a version that has the fix.
 */
export const CRASH_DECISIONS = ['named', 'linked', 'driver', 'fixed', 'open', 'back'] as const;
export type CrashDecision = (typeof CRASH_DECISIONS)[number];
/** Those that take the place of each other. */
export const OUTCOMES = ['driver', 'fixed', 'open', 'back'] as const satisfies CrashDecision[];

export type CrashState = { is: 'open' | 'driver' } | { is: 'fixed' | 'back'; version: string };

/** What a group is called: by a person, or else by the AI, or else by what it is and where. */
export interface CrashName {
	kind: CrashKind;
	place: string | null;
	title: string | null;
	byAi: boolean;
}

/** What one is called, in the words of the reader. */
export const callCrash = (
	kinds: Record<CrashKind, string>,
	{ kind, place, title }: Pick<CrashName, 'kind' | 'place' | 'title'>
): string => title ?? [kinds[kind], place].filter(Boolean).join(' · ');

/** One line of the list. */
export interface CrashRow extends CrashName {
	id: number;
	/** Those of the version that is looked for, or all of them. */
	reports: number;
	versions: number;
	firstAt: Date;
	lastAt: Date;
	state: CrashState;
	/** The problem of the hub it is about. */
	linked: LinkedPost | undefined;
}

/** Something many reports of a group have, and how many of a hundred. */
export interface Share {
	name: string;
	percent: number;
}

export const COMMON = ['settings', 'cards', 'drivers'] as const;
export type Common = (typeof COMMON)[number];

/** One report, as the viewer wrote it. */
export interface CrashReportRow {
	id: number;
	at: Date;
	version: string;
	system: string;
	card: string;
	/** Where the program was. Some crashes have none. */
	stack: string;
	details: string;
}

/** What the page of a problem says of the crashes it is about, to who may see them. */
export interface CrashLine extends CrashName {
	id: number;
	reports: number;
}

/** The group that is open. */
export interface OpenCrash {
	id: number;
	/** What the AI makes of it. */
	says: string | null;
	keys: string[];
	/** False when its reports say too little to be sure that it is one crash. */
	whole: boolean;
	charts: Charts;
	/** What many of the reports that are still kept have. Empty for one alone. */
	common: Record<Common, Share[]>;
	newest: CrashReportRow[];
	/** What this person decided last, while they can take it back. */
	undo: { id: number; what: CrashDecision } | undefined;
}

/** All of them together. */
export interface AllCrashes {
	reports: number;
	groups: number;
	/** The groups that came this week. */
	fresh: number;
	charts: Charts;
}

/** What is typed in a box: a problem, a version, or a title. */
export const CRASH_ASKS = ['problem', 'version', 'title'] as const;
export type CrashAsk = (typeof CRASH_ASKS)[number];

/** What the page shows. It is all in its address, so Back and a reload keep it. */
export interface CrashPlace {
	text: string;
	/** Only the groups that have reports from this one. */
	version: string;
	rows: number;
	/** The group that is open, and what is asked about it. */
	group?: number | undefined;
	ask?: CrashAsk | undefined;
}

/** "0.9.16", "0.9.17-beta.2", and "0.9.16+dev" for what was built after it. */
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[0-9A-Za-z.-]{1,30})?(?:\+dev)?$/;

/** Builds between two versions are many, and each is used by one person: they count as one. */
export function countedVersion(said: string): string {
	const [released, build] = said.split('+');
	return `${released ?? ''}${build ? '+dev' : ''}`;
}

const readParts = (version: string) => {
	const [, numbers = '', early = '', later] = /^([\d.]+)(-[^+]*)?(\+.*)?$/.exec(version) ?? [];
	return { numbers: numbers.split('.').map(Number), early, later: later ? 1 : 0 };
};

/** Which one came first: less than 0 when it is `a`. */
export function compareVersions(a: string, b: string): number {
	const [one, two] = [readParts(a), readParts(b)];
	for (const place of [0, 1, 2]) {
		const gap = (one.numbers[place] ?? 0) - (two.numbers[place] ?? 0);
		if (gap !== 0) return gap;
	}
	// A beta comes before its version.
	if (one.early !== two.early) {
		if (!one.early || !two.early) return one.early ? -1 : 1;
		return one.early.localeCompare(two.early, 'en', { numeric: true });
	}
	return one.later - two.later;
}

/** Those that have the most reports, the newest first, then all the others as one. */
export function chartVersions(counts: readonly Count[]): Count[] {
	const byReports = counts.toSorted((a, b) => b.reports - a.reports);
	const room = counts.length > MOST_VERSIONS ? MOST_VERSIONS - 1 : MOST_VERSIONS;
	const rest = byReports.slice(room).reduce((sum, { reports }) => sum + reports, 0);
	return [
		...byReports.slice(0, room).toSorted((a, b) => compareVersions(b.name, a.name)),
		...(rest > 0 ? [{ name: 'others', reports: rest }] : [])
	];
}

/** Reads the address of the page. Whatever is odd in it is left out, never an error. */
export function readCrashPlace(params: Pick<URLSearchParams, 'get'>): CrashPlace {
	const version = params.get('version') ?? '';
	const group = params.get('group') ?? '';
	const open = /^[1-9][0-9]{0,8}$/.test(group) ? Number(group) : undefined;
	return {
		text: readTyped(params.get('q') ?? '').slice(0, LONGEST_SEARCH),
		version: VERSION.test(version) ? version : '',
		rows: readRowsShown(params),
		group: open,
		ask: open ? CRASH_ASKS.find((one) => one === params.get('ask')) : undefined
	};
}

/** The end of its address, without what is already so. */
export function writeCrashPlace({ text, version, rows, group, ask }: Partial<CrashPlace>): string {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	if (version) params.set('version', version);
	if (rows && rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	if (group) params.set('group', String(group));
	if (group && ask) params.set('ask', ask);
	return params.toString();
}

/** What a button of the page did to a group, or why it did nothing. */
export type CrashAnswer = { id: number } & (
	| { done: CrashDecision | 'undone' }
	/** What was typed stays in its box. */
	| { why: 'wrong' | 'long'; ask: CrashAsk; text: string }
	| { why: 'gone' | 'late' | 'failed' }
);
