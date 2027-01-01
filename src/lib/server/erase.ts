import { forgetWritings } from './ai/same.ts';
import { eraseOldTokens } from './api/tokens.ts';
import { eraseTakenOut } from './archive.ts';
import { eraseOldBlocks } from './blocks.ts';
import { eraseRemovedFromBlog } from './blog/posts.ts';
import { eraseRemovedEvents } from './calendar.ts';
import { eraseRemovedComments } from './comments.ts';
import { eraseOldReports } from './crashes/arrive.ts';
import type { Database } from './db/index.ts';
import { eraseRemovedFromFeed } from './feed.ts';
import { eraseOldPulls } from './github/pulls.ts';
import { forgetAddresses } from './limit.ts';
import { eraseUnusedPhotos } from './photos.ts';
import { eraseOldRequests } from './requests.ts';
import { eraseOldBrowsers } from './sign-in/browsers.ts';
import { eraseOldCodes } from './sign-in/codes.ts';
import { eraseOldSessions } from './sign-in/sessions.ts';
import { eraseRemovedTaskComments } from './tasks.ts';

// What the hub keeps for a while only (docs/SPEC.md, section 13) goes when its time is over, also on a
// day when nobody comes: the Privacy page promises it. How long each thing lasts is said where it is
// written.

const MINUTE = 60 * 1000;
/** After the start, once the first pages are out. */
const SOON = MINUTE;
const EVERY = 10 * MINUTE;

const ALL: ((db: Database, now: Date) => Promise<void>)[] = [
	eraseRemovedComments,
	eraseRemovedTaskComments,
	eraseRemovedFromFeed,
	eraseRemovedFromBlog,
	eraseRemovedEvents,
	eraseUnusedPhotos,
	eraseOldRequests,
	eraseOldSessions,
	eraseOldBrowsers,
	eraseOldCodes,
	eraseOldBlocks,
	eraseOldTokens,
	eraseOldPulls,
	eraseOldReports,
	eraseTakenOut
];

/** Erases everything whose time is over. One that fails does not keep the others. */
export async function eraseOld(db: Database, now = new Date()): Promise<void> {
	forgetAddresses(now);
	forgetWritings(now);
	const problems: unknown[] = [];
	for (const erase of ALL) {
		try {
			await erase(db, now);
		} catch (problem) {
			problems.push(problem);
		}
	}
	if (problems.length > 0) throw new AggregateError(problems, 'Not everything was erased');
}

// "npm run dev" loads this module again after each change to it.
const started = globalThis as typeof globalThis & { auroraHubErase?: true };

/** Every ten minutes, until the hub stops. */
export function startErasing(db: Database): void {
	if (started.auroraHubErase) return;
	started.auroraHubErase = true;
	let timer: NodeJS.Timeout;
	let stopped = false;
	const next = (wait: number) => (timer = setTimeout(() => void round(), wait).unref());
	const round = async () => {
		try {
			await eraseOld(db);
		} catch (problem) {
			if (!stopped) console.error('What is kept for a while only:', problem);
		}
		if (!stopped) next(EVERY);
	};
	process.once('SIGTERM', () => {
		stopped = true;
		clearTimeout(timer);
	});
	next(SOON);
}
