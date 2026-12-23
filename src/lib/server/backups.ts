import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Backups } from '../backups.ts';

// How old the backups are (docs/SERVER.md). The hub makes none and reads none: the server does, and
// leaves two empty files in a folder the hub can look at, "here" and "away". What counts is the time
// of each file.

const HOUR = 3_600_000;

/** One each night: two that are missing are no accident. */
export const TOO_OLD = 50 * HOUR;

async function timeOf(file: string): Promise<Date | undefined> {
	try {
		return (await stat(file)).mtime;
	} catch {
		return undefined;
	}
}

/** Nothing when the hub was not told where to look. */
export async function readBackups(folder: string, now: Date): Promise<Backups | undefined> {
	if (!folder) return undefined;
	const [here, away] = await Promise.all([
		timeOf(join(folder, 'here')),
		timeOf(join(folder, 'away'))
	]);
	const isOld = (time: Date) => now.getTime() - time.getTime() > TOO_OLD;
	if (!here) return { is: 'none' };
	if (isOld(here)) return { is: 'stopped', last: here };
	if (!away) return { is: 'here-only', last: here };
	if (isOld(away)) return { is: 'stuck', last: away };
	return { is: 'safe', last: away };
}
