import type { Database } from '../db/index.ts';
import { SiteAway } from '../way-out.ts';
import { findPlace, listened, readConnection, readMeans, type Means } from './connection.ts';
import { followGitHub, followWhatMoved } from './follow.ts';
import { tellGitHub } from './tell.ts';
import { dropPasses } from './pass.ts';

// GitHub says at once what moves in the project (src/routes/github), and the hub tells it at once what
// the team decided. Both can fail: the hub looks again by itself.

const SOON = 5 * 1000;
const EVERY = 60 * 1000;
/** Between two looks at everything, when nothing calls. */
const WHOLE = 10 * 60 * 1000;
/** A change on GitHub makes several calls in a row: one look is enough for them all. */
const CALM = 2 * 1000;
/** Between two looks, on a busy day. */
const APART = 10 * 1000;

async function look(db: Database, means: Means | undefined): Promise<void> {
	const connection = means && (await readConnection(db, means));
	if (!connection) return;
	await listened(findPlace(db, connection, undefined));
	await dropPasses(db, means, connection);
}

// "npm run dev" loads this module again after each change to it.
const kept = globalThis as typeof globalThis & {
	auroraHubGitHub?: { hurry: (soon: boolean, all: boolean) => void };
};

/**
 * Something moved on GitHub: the hub looks in a moment. Or within the minute, for what moves all day
 * long. "all" is for what changes how the hub reads issues that did not move there.
 */
export function hurry(soon = true, all = false): void {
	kept.auroraHubGitHub?.hurry(soon, all);
}

/** Tells GitHub what waits, and looks at the project every ten minutes, until the hub stops. */
export function startGitHub(db: Database): void {
	if (kept.auroraHubGitHub) return;
	let timer: NodeJS.Timeout | undefined;
	let stopped = false;
	let running = false;
	let called = false;
	let hurried = false;
	let wholeAt = -Infinity;
	let lookedAt = -Infinity;

	const next = (wait: number) => {
		clearTimeout(timer);
		if (!stopped) timer = setTimeout(() => void round(), wait).unref();
	};
	const soon = () => Math.max(CALM, lookedAt + APART - Date.now());
	const round = async () => {
		running = true;
		const whole = Date.now() - wholeAt >= WHOLE;
		const follow = whole || called;
		called = hurried = false;
		try {
			const means = await readMeans();
			if (whole) {
				wholeAt = Date.now();
				await look(db, means);
			}
			await tellGitHub(db, means, whole);
			if (follow) {
				lookedAt = Date.now();
				await (whole ? followGitHub : followWhatMoved)(db, means);
			}
		} catch (reason) {
			// What moved is still to look at.
			called ||= follow;
			// Settings says that GitHub does not answer.
			if (!stopped && !(reason instanceof SiteAway)) console.error('GitHub:', reason);
		}
		running = false;
		next(hurried ? soon() : EVERY);
	};
	kept.auroraHubGitHub = {
		hurry: (isSoon, all) => {
			called = true;
			if (all) wholeAt = -Infinity;
			if (!isSoon || hurried) return;
			hurried = true;
			if (!running) next(soon());
		}
	};
	next(SOON);
	process.once('SIGTERM', () => {
		stopped = true;
		clearTimeout(timer);
	});
}
