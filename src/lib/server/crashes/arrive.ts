import { createHash } from 'node:crypto';
import { eq, lt, sql } from 'drizzle-orm';
import { compareVersions, COUNTED, countedVersion, type Counted } from '../../crashes.ts';
import type { Database } from '../db/index.ts';
import { crash, crashCount, crashDecision, crashReport } from '../db/schema.ts';
import { HourlyLimit } from '../limit.ts';
import { readSettings } from '../settings.ts';
import { readState } from './decide.ts';
import { EFFECTS, writeReport, type CrashReport } from './report.ts';
import { familyOf, signCrash, type NameFrame } from './signature.ts';

// A crash report arrives (docs/SPEC.md, section 7.7). Anyone can send one, without an account: the hub
// keeps nothing of who did, and no more than the viewer writes.

/** The most a report weighs: GitHub, where the viewer sends them too, takes no more. */
export const LARGEST_REPORT = 64 * 1024;

/** The reports of the last hour. In memory: the hub never writes down where one comes from. */
export const fromOne = new HourlyLimit(20);
export const fromEverybody = new HourlyLimit(600);

const vendorOf = (family: string) =>
	['NVIDIA', 'AMD', 'Intel', 'Apple'].find((vendor) => family.startsWith(vendor)) ??
	(family === 'other GPU' ? 'other' : 'unknown');

function systemOf(system = ''): string {
	const [windows] = /^Windows(?: 1[01])?\b/.exec(system) ?? [];
	if (windows) return windows;
	const known = ['macOS', 'Linux'].find((name) => system.includes(name));
	return known ?? (system ? 'other' : 'unknown');
}

/** "driver AMD proprietary driver 26.10.2 (LLPC), memory…" is 26.10.2. */
function driverOf(card = ''): string | undefined {
	const [, said = ''] = /driver ([^,]*)/.exec(card) ?? [];
	return /(?<!\S)\d[\d.]*\d/.exec(said)?.[0];
}

/** The settings that were on, without their levels. How far one sees is not one. */
function settingsOf({ last, atLoss }: CrashReport): string[] {
	const said = (label: string) => atLoss.get(label) ?? last.get(label);
	const effects = (said(EFFECTS) ?? '').split(',').map((one) => one.replace(/\d+$/, ''));
	const preset = said('Graphics preset');
	return [
		...new Set(effects.filter((one) => one && one !== 'scale' && one !== 'draw')),
		...(preset ? [`${preset} preset`] : [])
	];
}

/** What the tables keep of a report: its group, itself, and what it is counted by. */
export function sortReport(report: CrashReport, name?: NameFrame) {
	const text = writeReport(report);
	const { Version: version = '', System: system, GPU: gpu } = report.rows;
	const { id: signature, kind, keys, place, whole } = signCrash(report, name);
	const family = familyOf(gpu);
	const names: Record<Counted, string> = {
		version: countedVersion(version),
		vendor: vendorOf(family),
		system: systemOf(system)
	};
	return {
		group: { signature, kind, keys, place, whole },
		row: {
			// A crash has its own seconds, megabytes and places: no two of them say the same.
			digest: createHash('sha256').update(text, 'utf8').digest('hex'),
			version,
			system: system ?? '',
			card: (gpu ?? '').split(' (')[0] ?? '',
			family,
			driver: driverOf(gpu),
			settings: settingsOf(report),
			text
		},
		names
	};
}

/** Where a report is, once it is kept. */
export interface Received {
	/** Its number, the same each time it is sent. */
	number: number;
	crashId: number;
}

/** Keeps a report. One that was sent before is not counted again. */
export async function receiveCrash(
	db: Database,
	report: CrashReport,
	now = new Date(),
	name?: NameFrame
): Promise<Received> {
	const { group, row, names } = sortReport(report, name);
	await eraseOldReports(db, now);
	return db.transaction(async (step) => {
		// The same one can come twice at the same time.
		await step.execute(sql`select pg_advisory_xact_lock(hashtext(${`crash ${row.digest}`}))`);
		const [known] = await step
			.select({ number: crashReport.id, crashId: crashReport.crashId })
			.from(crashReport)
			.where(eq(crashReport.digest, row.digest));
		if (known) return known;

		// It holds the group until the end, so that what is decided meanwhile waits.
		const [held] = await step
			.insert(crash)
			.values({ ...group, firstAt: now, lastAt: now })
			.onConflictDoUpdate({
				target: crash.signature,
				set: { lastAt: sql`greatest(${crash.lastAt}, excluded.last_at)` }
			})
			.returning({ id: crash.id });
		if (!held) throw new Error('The crash was not kept');
		const crashId = held.id;
		const [kept] = await step
			.insert(crashReport)
			.values({ ...row, crashId, createdAt: now })
			.returning({ id: crashReport.id });
		if (!kept) throw new Error('The crash report was not kept');

		await step
			.insert(crashCount)
			.values(COUNTED.map((what) => ({ crashId, what, name: names[what], reports: 1 })))
			.onConflictDoUpdate({
				target: [crashCount.crashId, crashCount.what, crashCount.name],
				set: { reports: sql`${crashCount.reports} + 1` }
			});

		const state = await readState(step, crashId);
		if (state.is === 'fixed' && compareVersions(row.version, state.version) >= 0) {
			const back = { crashId, what: 'back', text: names.version, createdAt: now } as const;
			await step.insert(crashDecision).values(back);
		}
		return { number: kept.id, crashId };
	});
}

/** Deletes the reports that are older than a founder chose. Their group keeps its counts. */
export async function eraseOldReports(db: Database, now = new Date()): Promise<void> {
	const { 'crash-months': months } = await readSettings(db);
	const late = new Date(now);
	late.setUTCMonth(late.getUTCMonth() - months);
	await db.delete(crashReport).where(lt(crashReport.createdAt, late));
}
