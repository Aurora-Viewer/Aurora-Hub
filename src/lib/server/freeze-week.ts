import { eq, inArray } from 'drizzle-orm';
import { keepChange } from './activity.ts';
import type { Database } from './db/index.ts';
import { setting } from './db/schema.ts';
import { endOver, readFreeze, setFreeze } from './freeze.ts';
import { readCycle } from './releases.ts';

// The bugfix freeze of every release-candidate week (docs/SPEC.md, section 7.5). It starts and ends
// by itself, as the calendar says. Founders have the last word: one they end does not come back
// before the next release.

const SWITCH = 'freeze-every-week';
const LAST = 'freeze-by-itself';
const MINUTE = 60 * 1000;

/** When the hub last found that the week of fixes began, and until when its own freeze lasts. */
interface Last {
	at: string;
	until: string | null;
}

/** Whether it does. Off until a founder wants it. */
export async function readEveryWeek(db: Database): Promise<boolean> {
	const [kept] = await db
		.select({ value: setting.value })
		.from(setting)
		.where(eq(setting.name, SWITCH));
	return kept?.value === 'yes';
}

async function keep(db: Database, name: string, value: string, now: Date): Promise<void> {
	const next = { value, updatedAt: now };
	await db
		.insert(setting)
		.values({ name, ...next })
		.onConflictDoUpdate({ target: setting.name, set: next });
}

/** The freeze that is on stays when a founder turns this off: they end it apart. */
export async function setEveryWeek(
	db: Database,
	by: { id: string },
	wanted: boolean,
	now = new Date()
): Promise<void> {
	await db.transaction(async (step) => {
		if ((await readEveryWeek(step)) === wanted) return;
		const value = (on: boolean) => (on ? 'yes' : 'no');
		await keep(step, SWITCH, value(wanted), now);
		// In the middle of such a week, it starts at once, even after one that was ended.
		if (wanted && !(await readFreeze(step, now))) await keep(step, LAST, 'null', now);
		const made = { name: SWITCH, before: value(!wanted), after: value(wanted) };
		await keepChange(step, by, { what: 'freeze-every-week', ...made }, now);
	});
	if (wanted) await followCalendar(db, now);
}

/** Starts the freeze, moves its end or ends it, when the calendar says so. */
export async function followCalendar(db: Database, now = new Date()): Promise<void> {
	const over = await endOver(db, now);
	await db.transaction(async (step) => {
		// One at a time: a founder can turn it on in the same moment.
		const kept = await step
			.select({ name: setting.name, value: setting.value })
			.from(setting)
			.where(inArray(setting.name, [SWITCH, LAST]))
			.orderBy(setting.name)
			.for('update');
		const read = (name: string) => kept.find((row) => row.name === name)?.value;
		if (read(SWITCH) !== 'yes') return;
		const last = JSON.parse(read(LAST) ?? 'null') as Last | null;
		const keepLast = (until: Date | null) => {
			const made: Last = { at: now.toISOString(), until: until?.toISOString() ?? null };
			return keep(step, LAST, JSON.stringify(made), now);
		};

		const [cycle, freeze] = await Promise.all([readCycle(step, now), readFreeze(step, now)]);
		const release = cycle && now >= cycle.candidate ? cycle.release.at : undefined;
		if (freeze?.until && freeze.until.toISOString() === last?.until) {
			// The hub started this one: it goes with the release, that can move or be gone.
			if (release?.getTime() === freeze.until.getTime()) return;
			await setFreeze(step, undefined, release && { until: release }, now);
			if (release) await keepLast(release);
			else await keep(step, LAST, 'null', now);
			return;
		}
		if (!cycle || !release) return;
		// Once for each release: a founder ended it since, or theirs was on already. One that ended by
		// itself before the release goes on until it.
		if (last && new Date(last.at) >= cycle.opens && !over) return;
		if (!freeze) await setFreeze(step, undefined, { until: release }, now);
		await keepLast(freeze ? null : release);
	});
}

// "npm run dev" loads this module again after each change to it.
const started = globalThis as typeof globalThis & { auroraHubFreeze?: true };

/** Looks at the calendar every minute, until the hub stops. */
export function startFreezes(db: Database): void {
	if (started.auroraHubFreeze) return;
	started.auroraHubFreeze = true;
	let timer: NodeJS.Timeout;
	let stopped = false;
	const next = () => (timer = setTimeout(() => void round(), MINUTE).unref());
	const round = async () => {
		try {
			await followCalendar(db);
		} catch (problem) {
			if (!stopped) console.error('The freeze of the week:', problem);
		}
		if (!stopped) next();
	};
	process.once('SIGTERM', () => {
		stopped = true;
		clearTimeout(timer);
	});
	next();
}
