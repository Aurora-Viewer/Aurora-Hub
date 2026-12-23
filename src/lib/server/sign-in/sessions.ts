import { and, desc, eq, gt, lte, ne } from 'drizzle-orm';
import type { Blocked } from '../../blocks.ts';
import type { Locale } from '../../i18n/index.ts';
import { rightsOf, type Right, type Role } from '../../roles.ts';
import { blockColumns, countBlock, findBlockAgain, isTheirBlock } from '../blocks.ts';
import type { Database } from '../db/index.ts';
import { readChoices } from '../members.ts';
import type { DeviceName } from '../../profile.ts';
import { block, person, session } from '../db/schema.ts';
import { keepBrowser } from './browsers.ts';
import { readDevice, type Device } from './device.ts';
import type { Avatar } from './relay.ts';
import { fingerprint, newSecret } from './secret.ts';

/** Who does something. */
export interface Doer {
	id: string;
	/** The agent that does it for them, as they named its token. */
	via?: string | undefined;
}

/** Who is signed in, as the server knows them. */
export interface Person extends Doer {
	username: string;
	role: Role;
	/** What their role opens today. */
	rights: readonly Right[];
	/** Their photo: /photos/[id]. */
	photo: string | null;
	/** Pictures with adult content are not blurred for them. */
	showAdult: boolean;
	/** The news is said to them in Second Life too. */
	chatNews: boolean;
	/** They only read, until then and for that reason. */
	blocked: Blocked | null;
}

const HOUR = 3_600_000;
/** A session ends by itself after 30 days without a visit. */
export const SESSION_LASTS = 30 * 24 * HOUR;

/** What a browser says of itself, as the table has it. */
const columnsOf = ({ kind, browser, system }: Device) => ({ device: kind, browser, system });

interface Opening {
	role?: Role | undefined;
	/** The browser, in its own words. */
	userAgent?: string | null;
	/** The country it says it is in. */
	country?: string | undefined;
	/** What this browser keeps, to have codes of its own next time. */
	browser?: string;
	now?: Date;
}

/** Signs an avatar in, for the first time or again. Gives what their browser keeps. */
export async function openSession(
	db: Database,
	avatar: Avatar,
	{ role, userAgent, country, browser, now = new Date() }: Opening = {}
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
		await step.insert(session).values({
			tokenHash: fingerprint(token),
			personId: signedIn.id,
			...(userAgent && columnsOf(readDevice(userAgent))),
			country,
			createdAt: now,
			lastSeenAt: now
		});
		const them = { id: signedIn.id, avatarKey: key };
		await findBlockAgain(step, them, now);
		if (browser) await keepBrowser(step, browser, them, now);
	});
	return token;
}

/** Those that ended by themselves. */
export async function eraseOldSessions(db: Database, now: Date): Promise<void> {
	await db.delete(session).where(lte(session.lastSeenAt, new Date(now.getTime() - SESSION_LASTS)));
}

/** What is read of someone, besides their rights. */
export const personColumns = {
	id: person.id,
	username: person.username,
	role: person.role,
	photo: person.photoId,
	showAdult: person.showAdult,
	chatNews: person.chatNews
};

/** Who this browser is signed in as. Read at each request: a role that changes, or a block, counts
 * at once. */
export async function readSession(
	db: Database,
	token: string,
	now = new Date(),
	userAgent?: string | null
): Promise<{ person: Person; locale: Locale | null; longer: boolean } | undefined> {
	const mine = eq(session.tokenHash, fingerprint(token));
	const [[found], choices] = await Promise.all([
		db
			.select({
				...personColumns,
				locale: person.locale,
				lastSeenAt: session.lastSeenAt,
				block: blockColumns
			})
			.from(session)
			.innerJoin(person, eq(person.id, session.personId))
			.leftJoin(block, isTheirBlock(now))
			.where(and(mine, gt(session.lastSeenAt, new Date(now.getTime() - SESSION_LASTS)))),
		readChoices(db)
	]);
	if (!found) return undefined;
	const { lastSeenAt, locale, block: theirs, ...who } = found;
	const blocked = countBlock(who.role, theirs);
	// Once an hour is enough to know that someone still comes.
	const longer = now.getTime() - lastSeenAt.getTime() > HOUR;
	if (longer) {
		const says = userAgent && columnsOf(readDevice(userAgent));
		await db
			.update(session)
			.set({ lastSeenAt: now, ...says })
			.where(mine);
	}
	return { person: { ...who, rights: rightsOf(who.role, choices), blocked }, locale, longer };
}

/** The language someone reads the hub in: Second Life hears it too. */
export async function keepLocale(db: Database, personId: string, locale: Locale): Promise<void> {
	await db.update(person).set({ locale }).where(eq(person.id, personId));
}

export async function closeSession(db: Database, token: string): Promise<void> {
	await db.delete(session).where(eq(session.tokenHash, fingerprint(token)));
}

/** One line of "Where you're signed in". */
export interface SignedIn extends DeviceName {
	id: string;
	/** In two letters. */
	country: string | null;
	lastSeenAt: Date;
	/** The browser that asks. */
	here: boolean;
}

/** Where someone is signed in: the browser that asks first, then the last used. */
export async function readSessions(
	db: Database,
	personId: string,
	token: string,
	now = new Date()
): Promise<SignedIn[]> {
	const mine = fingerprint(token);
	const found = await db
		.select()
		.from(session)
		.where(
			and(
				eq(session.personId, personId),
				gt(session.lastSeenAt, new Date(now.getTime() - SESSION_LASTS))
			)
		)
		.orderBy(desc(session.lastSeenAt), desc(session.createdAt));
	return found
		.map(({ id, device, browser, system, country, lastSeenAt, tokenHash }) => ({
			id,
			device,
			browser,
			system,
			country,
			lastSeenAt,
			here: tokenHash === mine
		}))
		.sort((a, b) => Number(b.here) - Number(a.here));
}

/**
 * Signs someone out of their other browsers: of one, or of them all. The one that asks stays. Gives
 * those it was.
 */
export async function closeOthers(
	db: Database,
	personId: string,
	token: string,
	id?: string
): Promise<DeviceName[]> {
	return db
		.delete(session)
		.where(
			and(
				eq(session.personId, personId),
				ne(session.tokenHash, fingerprint(token)),
				id === undefined ? undefined : eq(session.id, id)
			)
		)
		.returning({ device: session.device, browser: session.browser, system: session.system });
}
