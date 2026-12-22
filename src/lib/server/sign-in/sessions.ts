import { and, eq, gt, lte } from 'drizzle-orm';
import type { Role } from '../../roles.ts';
import type { Database } from '../db/index.ts';
import { person, session } from '../db/schema.ts';
import type { Avatar } from './relay.ts';
import { fingerprint, newSecret } from './secret.ts';

/** Who is signed in, as the server knows them. */
export interface Person {
	id: string;
	username: string;
	role: Role;
}

const HOUR = 3_600_000;
/** A session ends by itself after 30 days without a visit. */
export const SESSION_LASTS = 30 * 24 * HOUR;

/** Signs an avatar in, for the first time or again. Gives what their browser keeps. */
export async function openSession(
	db: Database,
	avatar: Avatar,
	{ role, now = new Date() }: { role?: Role | undefined; now?: Date } = {}
): Promise<string> {
	const token = newSecret();
	await db.transaction(async (step) => {
		// The avatar's key is who they are. The rest follows: it can change in Second Life. What is not
		// known this time stays as it was.
		const { key, username, born, paymentInfo } = avatar;
		const known = { username, role, born, paymentInfo };
		const [signedIn] = await step
			.insert(person)
			.values({ avatarKey: key, ...known })
			.onConflictDoUpdate({ target: person.avatarKey, set: known })
			.returning({ id: person.id });
		if (!signedIn) throw new Error('The account was not kept');
		await step
			.delete(session)
			.where(lte(session.lastSeenAt, new Date(now.getTime() - SESSION_LASTS)));
		await step.insert(session).values({
			tokenHash: fingerprint(token),
			personId: signedIn.id,
			createdAt: now,
			lastSeenAt: now
		});
	});
	return token;
}

/** Who this browser is signed in as. Read at each request: a role that changes counts at once. */
export async function readSession(
	db: Database,
	token: string,
	now = new Date()
): Promise<{ person: Person; longer: boolean } | undefined> {
	const mine = eq(session.tokenHash, fingerprint(token));
	const [found] = await db
		.select({
			id: person.id,
			username: person.username,
			role: person.role,
			lastSeenAt: session.lastSeenAt
		})
		.from(session)
		.innerJoin(person, eq(person.id, session.personId))
		.where(and(mine, gt(session.lastSeenAt, new Date(now.getTime() - SESSION_LASTS))));
	if (!found) return undefined;
	const { lastSeenAt, ...who } = found;
	// Once an hour is enough to know that someone still comes.
	const longer = now.getTime() - lastSeenAt.getTime() > HOUR;
	if (longer) await db.update(session).set({ lastSeenAt: now }).where(mine);
	return { person: who, longer };
}

export async function closeSession(db: Database, token: string): Promise<void> {
	await db.delete(session).where(eq(session.tokenHash, fingerprint(token)));
}
