import { and, eq, gt, lte } from 'drizzle-orm';
import type { Database } from '../db/index.ts';
import { knownBrowser } from '../db/schema.ts';
import { fingerprint } from './secret.ts';

// A browser where someone signed in keeps a random mark. It signs nobody in: it only gives this
// browser codes of its own for that avatar, so that nobody can use them up by asking in their name.
// The database has a fingerprint for each avatar: many people have several, and whether they are the
// same person is nobody's business.

/** After the last time someone signed in there. */
export const BROWSER_LASTS = 365 * 24 * 3_600_000;

const hashOf = (browser: string, avatarKey: string) => fingerprint(`${browser} ${avatarKey}`);

type Reader = Pick<Database, 'select'>;
type Writer = Pick<Database, 'insert'>;

/** The fingerprint of a browser where this avatar signed in before. Of another one, nothing. */
export async function findBrowser(
	db: Reader,
	browser: string,
	avatarKey: string,
	now: Date
): Promise<string | undefined> {
	const [known] = await db
		.select({ browserHash: knownBrowser.browserHash })
		.from(knownBrowser)
		.where(
			and(
				eq(knownBrowser.browserHash, hashOf(browser, avatarKey)),
				gt(knownBrowser.lastUsedAt, new Date(now.getTime() - BROWSER_LASTS))
			)
		);
	return known?.browserHash;
}

/** Nobody signed in there for a year. */
export async function eraseOldBrowsers(db: Database, now: Date): Promise<void> {
	await db
		.delete(knownBrowser)
		.where(lte(knownBrowser.lastUsedAt, new Date(now.getTime() - BROWSER_LASTS)));
}

/** Someone just signed in there. */
export async function keepBrowser(
	db: Writer,
	browser: string,
	{ id, avatarKey }: { id: string; avatarKey: string },
	now: Date
): Promise<void> {
	await db
		.insert(knownBrowser)
		.values({ browserHash: hashOf(browser, avatarKey), personId: id, lastUsedAt: now })
		.onConflictDoUpdate({
			target: knownBrowser.browserHash,
			// The same avatar can have a new account.
			set: { personId: id, lastUsedAt: now }
		});
}
