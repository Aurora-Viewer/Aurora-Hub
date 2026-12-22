// The labels of the team's work and the bugfix freeze (docs/SPEC.md, sections 7.3 and 7.5), shared by
// the pages and the server. Residents never see any of it.

/** The colours of their dots: variables of app.css. */
export const LABEL_COLOURS = [
	'violet',
	'teal',
	'success',
	'warn',
	'indigo',
	'amber',
	'danger',
	'text-3'
] as const;

export interface Label {
	id: number;
	/** The same as on GitHub. */
	name: string;
	colour: (typeof LABEL_COLOURS)[number];
	/** What kind of work it is, and not what part of Aurora it is about. The hub needs these. */
	isKind: boolean;
	/** The posts that have it can start during a bugfix freeze. */
	inFreeze: boolean;
}

/** While it lasts, only posts with one of its labels get an issue on GitHub. */
export interface Freeze {
	/** Empty: until a founder turns it off. */
	until: Date | null;
	/** Their names. */
	labels: string[];
}

/** What a post has, for the team. */
export interface PostLabels {
	/** All there are, for whoever chooses. */
	all: Label[];
	/** Those of the post. */
	has: number[];
	/** The freeze keeps it from starting. */
	frozen: boolean;
}

export const LONGEST_LABEL = 24;

/** "Voice chat" is written "voice-chat". Nothing when no letter is left. */
export function readLabelName(typed: string): string | undefined {
	const name = typed
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return name && name.length <= LONGEST_LABEL ? name : undefined;
}

const HOUR = 60 * 60 * 1000;
const paris = new Intl.DateTimeFormat('en', {
	timeZone: 'Europe/Paris',
	weekday: 'short',
	hour: 'numeric',
	hourCycle: 'h23'
});

/** Aurora comes out on a Thursday, at 21:00 in Paris: the next ones a freeze can last until. */
export function releaseDays(now: Date, count = 3): Date[] {
	const found: Date[] = [];
	for (let at = Math.floor(now.getTime() / HOUR) * HOUR + HOUR; found.length < count; at += HOUR) {
		const day = new Date(at);
		if (paris.format(day) === 'Thu, 21') found.push(day);
	}
	return found;
}

/** How a form and the database say it: "off", "on", or the day it ends. */
export const writeFreeze = (freeze: Pick<Freeze, 'until'> | undefined): string =>
	freeze ? (freeze.until?.toISOString() ?? 'on') : 'off';

/** The other way round. One that ended is off, and so is anything else. */
export function readFreezeUntil(value: string, now: Date): { until: Date | null } | undefined {
	if (value === 'on') return { until: null };
	const until = new Date(value);
	return until.getTime() > now.getTime() ? { until } : undefined;
}
