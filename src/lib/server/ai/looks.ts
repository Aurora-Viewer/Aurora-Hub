import type { Database } from '../db/index.ts';
import { readAiMeans } from './connection.ts';
import { nameNextCrash } from './crash.ts';
import { compareImported } from './imported.ts';
import { lookAtNext } from './look.ts';

// What the hub asks the AI by itself, while it is on: about the new posts, about the crashes, and about
// the posts from before the hub once a founder said so.

/** How long before the hub sees that there is something new to look at. */
const WAIT = 10_000;

// Like the database: "npm run dev" starts the hub again after each change to it.
const kept = globalThis as typeof globalThis & { auroraHubLooks?: true };

/** Looks at all of them, one after the other. */
export function startLooks(db: Database): void {
	if (kept.auroraHubLooks) return;
	kept.auroraHubLooks = true;
	let timer: NodeJS.Timeout;
	let stopped = false;
	const next = () => (timer = setTimeout(() => void round(), WAIT).unref());
	const round = async () => {
		try {
			let more = true;
			while (more && !stopped) {
				const means = await readAiMeans();
				// A new post comes first: someone may wait for it. Those from before the hub are many.
				more =
					(await lookAtNext(db, means)) ||
					(await nameNextCrash(db, means)) ||
					(await compareImported(db, means));
			}
		} catch (problem) {
			if (!stopped) console.error('The looks of the AI:', problem);
		}
		if (!stopped) next();
	};
	process.once('SIGTERM', () => {
		stopped = true;
		clearTimeout(timer);
	});
	next();
}
