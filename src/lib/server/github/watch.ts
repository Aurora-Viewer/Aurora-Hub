import type { Database } from '../db/index.ts';
import { SiteAway } from '../way-out.ts';
import { findPlace, listened, readConnection, readMeans } from './connection.ts';

// GitHub says at once what moves in the project (src/routes/github). A call can be lost, though: the
// hub also looks by itself, now and then.

const SOON = 5 * 1000;
const EVERY = 10 * 60 * 1000;

async function look(db: Database): Promise<void> {
	const means = await readMeans();
	const connection = means && (await readConnection(db, means));
	if (connection) await listened(findPlace(db, connection, undefined));
}

// "npm run dev" loads this module again after each change to it.
const kept = globalThis as typeof globalThis & { auroraHubGitHub?: true };

/** Looks at the project every ten minutes, until the hub stops. */
export function startGitHub(db: Database): void {
	if (kept.auroraHubGitHub) return;
	kept.auroraHubGitHub = true;
	let timer: NodeJS.Timeout;
	let stopped = false;
	const next = (wait: number) => (timer = setTimeout(() => void round(), wait).unref());
	const round = async () => {
		try {
			await look(db);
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
