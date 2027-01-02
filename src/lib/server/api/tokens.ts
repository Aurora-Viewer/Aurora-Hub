import { and, asc, desc, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { MOST_TOKENS, type TokenLasts, type TokenRow } from '../../agents.ts';
import { UNDO_LASTS } from '../../progress.ts';
import { can, rightsOf, type Right } from '../../roles.ts';
import type { Database } from '../db/index.ts';
import { agentToken, person } from '../db/schema.ts';
import { readChoices } from '../members.ts';
import { fingerprint, newSecret } from '../sign-in/secret.ts';
import { personColumns, type Person } from '../sign-in/sessions.ts';

// The tokens of the agents. One opens the API and nothing else: no page of the hub reads it.

/** People see at once what it is, and so do the sites that look for keys in public code. */
const START = 'ahub_';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/**
 * What an agent has of the rights of its owner. The others are decisions: a person takes them on the
 * hub, so an agent cannot approve, give work, moderate or go past a freeze even by mistake. That it can
 * take a task for its owner is in giving.ts.
 */
const TO_READ: readonly Right[] = ['tasks', 'crashes', 'test-bench'];
const TO_WRITE: readonly Right[] = ['change-posts', 'link-github', 'write-api'];

const isTheirs = (me: string, now: Date) =>
	and(eq(agentToken.personId, me), isNull(agentToken.stoppedAt), gt(agentToken.endsAt, now));

/**
 * One that was stopped is kept no longer than its Undo. What its agent wrote has the name of the agent
 * by itself.
 */
export async function eraseOldTokens(db: Database, now: Date): Promise<void> {
	const late = new Date(now.getTime() - UNDO_LASTS);
	await db
		.delete(agentToken)
		.where(or(lte(agentToken.endsAt, now), lte(agentToken.stoppedAt, late)));
}

/** Makes one, and gives it: the hub only keeps its fingerprint. Nothing when they have enough. */
export async function makeToken(
	db: Database,
	me: Pick<Person, 'id' | 'rights'>,
	{ name, days, writes }: { name: string; days: TokenLasts; writes: boolean },
	now = new Date()
): Promise<string | undefined> {
	const token = START + newSecret();
	return db.transaction(async (step) => {
		// One at a time for a person, so that nobody has more than the most.
		await step.select({ id: person.id }).from(person).where(eq(person.id, me.id)).for('update');
		if ((await step.$count(agentToken, isTheirs(me.id, now))) >= MOST_TOKENS) return undefined;
		await step.insert(agentToken).values({
			tokenHash: fingerprint(token),
			personId: me.id,
			name,
			writes: writes && can(me, 'write-api'),
			createdAt: now,
			endsAt: new Date(now.getTime() + days * DAY)
		});
		return token;
	});
}

/** Those that work, the newest first. */
export const readTokens = (db: Database, me: string, now = new Date()): Promise<TokenRow[]> =>
	db
		.select({
			id: agentToken.id,
			name: agentToken.name,
			writes: agentToken.writes,
			endsAt: agentToken.endsAt,
			lastUsedAt: agentToken.lastUsedAt
		})
		.from(agentToken)
		.where(isTheirs(me, now))
		.orderBy(desc(agentToken.createdAt), desc(agentToken.id));

/** Its agent is out from then on. Gives its name. */
export async function stopToken(
	db: Database,
	me: string,
	id: string,
	now = new Date()
): Promise<string | undefined> {
	const [stopped] = await db
		.update(agentToken)
		.set({ stoppedAt: now })
		.where(and(eq(agentToken.id, id), isTheirs(me, now)))
		.returning({ name: agentToken.name });
	return stopped?.name;
}

/** Undo. Gives its name, or nothing when it is too late. */
export async function startTokenAgain(
	db: Database,
	me: string,
	id: string,
	now = new Date()
): Promise<string | undefined> {
	const [back] = await db
		.update(agentToken)
		.set({ stoppedAt: null })
		.where(
			and(
				eq(agentToken.id, id),
				eq(agentToken.personId, me),
				gt(agentToken.stoppedAt, new Date(now.getTime() - UNDO_LASTS)),
				gt(agentToken.endsAt, now)
			)
		)
		.returning({ name: agentToken.name });
	return back?.name;
}

/** Whom an agent works for, and what it may do for them. */
export interface Agent {
	/** Its owner, with the rights an agent has, and the name of its token. */
	person: Person;
	tokenId: string;
	writes: boolean;
	endsAt: Date;
}

/** Whose token this is. Read at each request: a role that changes, or a token that stops, counts at once. */
export async function readAgent(
	db: Database,
	token: string,
	now = new Date()
): Promise<Agent | undefined> {
	if (!token.startsWith(START)) return undefined;
	const mine = eq(agentToken.tokenHash, fingerprint(token));
	const [[found], choices] = await Promise.all([
		db
			.select({ who: personColumns, token: agentToken })
			.from(agentToken)
			.innerJoin(person, eq(person.id, agentToken.personId))
			.where(and(mine, isNull(agentToken.stoppedAt), gt(agentToken.endsAt, now))),
		readChoices(db)
	]);
	if (!found) return undefined;
	const { id, name, endsAt, lastUsedAt } = found.token;
	if (!lastUsedAt || now.getTime() - lastUsedAt.getTime() > MINUTE) {
		await db.update(agentToken).set({ lastUsedAt: now }).where(mine);
	}
	const has = rightsOf(found.who.role, choices);
	const writes = found.token.writes && has.includes('write-api');
	const rights = has.filter(
		(right) => TO_READ.includes(right) || (writes && TO_WRITE.includes(right))
	);
	// Only the team writes with one, and nobody of the team is blocked.
	const who = { ...found.who, rights, via: name, blocked: null };
	return { person: who, tokenId: id, writes, endsAt };
}

/** Their tokens, in what the hub has about them. */
export async function collectTokens(db: Database, me: string) {
	const found = await db
		.select()
		.from(agentToken)
		.where(eq(agentToken.personId, me))
		.orderBy(asc(agentToken.createdAt));
	return found.map(({ name, writes, createdAt, endsAt, lastUsedAt, stoppedAt }) => ({
		name,
		access: writes ? 'read and write' : 'read only',
		made: createdAt,
		ends: endsAt,
		lastUsed: lastUsedAt,
		stopped: stoppedAt
	}));
}
