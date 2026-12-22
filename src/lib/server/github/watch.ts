import type { Database } from '../db/index.ts';
import { SiteAway } from '../way-out.ts';
import { findPlace, listened, readConnection, readMeans, type Means } from './connection.ts';
import { tellGitHub } from './issues.ts';

// GitHub says at once what moves in the project (src/routes/github), and the hub tells it at once what
// the team decided. Both can fail: the hub looks again by itself.

const SOON = 5 * 1000;
const EVERY = 60 * 1000;
/** Rounds between two looks at the whole project. */
const LOOK = 10;

async function look(db: Database, means: Means | undefined): Promise<void> {
	const connection = means && (await readConnection(db, means));
	if (connection) await listened(findPlace(db, connection, undefined));
}

// "npm run dev" loads this module again after each change to it.
const kept = globalThis as typeof globalThis & { auroraHubGitHub?: true };

/** Tells GitHub what waits, and looks at the project every ten minutes, until the hub stops. */
export function startGitHub(db: Database): void {
	if (kept.auroraHubGitHub) return;
	kept.auroraHubGitHub = true;
	let timer: NodeJS.Timeout;
	let stopped = false;
	let rounds = 0;
	const next = (wait: number) => (timer = setTimeout(() => void round(), wait).unref());
	const round = async () => {
		try {
			const means = await readMeans();
			const whole = rounds++ % LOOK === 0;
			if (whole) await look(db, means);
			await tellGitHub(db, means, whole);
		} catch (problem) {
			// Settings says that GitHub does not answer.
			if (!stopped && !(problem instanceof SiteAway)) console.error('GitHub:', problem);
		}
		if (!stopped) next(EVERY);
	};
	process.once('SIGTERM', () => {
		stopped = true;
		clearTimeout(timer);
	});
	next(SOON);
}
