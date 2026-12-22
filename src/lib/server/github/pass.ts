import { and, eq, isNotNull } from 'drizzle-orm';
import { can, rightsOf } from '../../roles.ts';
import type { Database } from '../db/index.ts';
import { githubAccount, person } from '../db/schema.ts';
import { readChoices } from '../members.ts';
import { seal, unseal } from '../sealed.ts';
import type { Asked } from '../way-out.ts';
import { askPass, forgetAccount, giveBack, type Pass } from './account.ts';
import { GitHubRefused, say } from './app.ts';
import { readConnection, type Connection, type Means } from './connection.ts';

// What GitHub let the hub do in the name of someone, for who answers reviews (docs/SPEC.md, 8.3). It
// is locked in the database, works for a few hours, and gives the next one once.

const MINUTE = 60 * 1000;

const open = (means: Means, keys: string | null | undefined): Pass | undefined => {
	const text = keys && unseal(means.key, keys);
	return text ? (JSON.parse(text) as Pass) : undefined;
};

const hold = async (db: Database, me: string) => {
	const [found] = await db
		.select({ keys: githubAccount.keys })
		.from(githubAccount)
		.where(eq(githubAccount.personId, me))
		.for('update');
	return found?.keys;
};

const keep = (db: Database, me: string, keys: string | null) =>
	db.update(githubAccount).set({ keys }).where(eq(githubAccount.personId, me));

/** Their pass, new when the last one ends. Nothing when they have to link their account again. */
function passOf(
	db: Database,
	means: Means,
	{ keys }: Connection,
	me: string,
	now: number
): Promise<Pass | undefined> {
	// Two at once would both use what gives the next one: it works once.
	return db.transaction(async (step) => {
		const pass = open(means, await hold(step, me));
		if (!pass?.until || pass.until - MINUTE > now) return pass;
		try {
			if (!pass.next) throw new GitHubRefused(401, '', 'It ended');
			const proof = { grant_type: 'refresh_token', refresh_token: pass.next };
			const next = await askPass(means, keys, proof, now);
			await keep(step, me, seal(means.key, JSON.stringify(next)));
			return next;
		} catch (reason) {
			if (!(reason instanceof GitHubRefused)) throw reason;
			await keep(step, me, null);
			return undefined;
		}
	});
}

/** Says something to GitHub in the name of someone. Nothing when they have to link their account again. */
export async function askAs(
	db: Database,
	means: Means,
	connection: Connection,
	me: string,
	{ method, path, body }: { method: Asked['method']; path: string; body: object },
	now = Date.now()
): Promise<{ said: unknown } | undefined> {
	const pass = await passOf(db, means, connection, me, now);
	if (!pass) return undefined;
	try {
		const authorization = `Bearer ${pass.token}`;
		return { said: await say(means.out, { method, path, body, authorization }) };
	} catch (reason) {
		if (!(reason instanceof GitHubRefused) || reason.status !== 401) throw reason;
		// They took it back on GitHub.
		await keep(db, me, null);
		return undefined;
	}
}

/** Gives back what GitHub let the hub do for them. It wants a pass that still works for that. */
async function letGo(means: Means, { keys }: Connection, pass: Pass): Promise<void> {
	let last = pass;
	if (pass.until && pass.until < Date.now() && pass.next) {
		const proof = { grant_type: 'refresh_token', refresh_token: pass.next };
		const next = await askPass(means, keys, proof).catch(() => undefined);
		// It ended for good: there is nothing left to give back.
		if (!next) return;
		last = next;
	}
	await giveBack(means, keys, last);
}

/** The hub can write reviews in their name. */
export async function hasPass(db: Database, me: string): Promise<boolean> {
	const mine = and(eq(githubAccount.personId, me), isNotNull(githubAccount.keys));
	return (await db.$count(githubAccount, mine)) > 0;
}

/** What gives back, once the hub forgot their account, what GitHub let it do for them. */
export async function readGivingBack(
	db: Database,
	means: Means | undefined,
	me: string
): Promise<() => Promise<void>> {
	const [found] = await db
		.select({ keys: githubAccount.keys })
		.from(githubAccount)
		.where(eq(githubAccount.personId, me));
	const pass = means && open(means, found?.keys);
	const connection = pass && (await readConnection(db, means));
	return async () => {
		if (connection) await letGo(means, connection, pass);
	};
}

/** The hub forgets the GitHub account of someone. */
export async function unlinkAccount(
	db: Database,
	means: Means | undefined,
	me: string
): Promise<void> {
	const giveBack = await readGivingBack(db, means, me);
	await forgetAccount(db, me);
	await giveBack();
}

/** Gives back the passes of those who do not answer reviews any more. */
export async function dropPasses(
	db: Database,
	means: Means,
	connection: Connection
): Promise<void> {
	const choices = await readChoices(db);
	const kept = await db
		.select({ id: person.id, role: person.role })
		.from(githubAccount)
		.innerJoin(person, eq(person.id, githubAccount.personId))
		.where(isNotNull(githubAccount.keys));
	for (const { id, role } of kept) {
		if (can({ rights: rightsOf(role, choices) }, 'answer-reviews')) continue;
		const pass = await db.transaction(async (step) => {
			const found = open(means, await hold(step, id));
			await keep(step, id, null);
			return found;
		});
		if (pass) await letGo(means, connection, pass);
	}
}
