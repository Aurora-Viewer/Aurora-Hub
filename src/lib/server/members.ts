import { and, asc, count, desc, eq, ilike, isNotNull } from 'drizzle-orm';
import type { MemberRow, MemberSearch } from '../members.ts';
import { isSwitchedOn, type Choice, type Role, type Switched } from '../roles.ts';
import { keepChange } from './activity.ts';
import { countBlock, blockColumns, isTheirBlock } from './blocks.ts';
import { contains, isShown } from './board.ts';
import type { Database } from './db/index.ts';
import { block, person, post, roleRight } from './db/schema.ts';

// The members and what their roles open (docs/SPEC.md, section 7.11): the founders' page.

/** Someone who signed in once. The made-up people of the test site have no account. */
const isMember = isNotNull(person.avatarKey);

/** The members, the team first. */
export async function readMembers(
	db: Database,
	{ text, role, rows }: MemberSearch,
	now = new Date()
): Promise<{ members: MemberRow[]; total: number }> {
	// "Nova Wren" is nova.wren.
	const name = text.toLowerCase().replace(/\s+/g, '.');
	const where = and(
		isMember,
		role ? eq(person.role, role) : undefined,
		name ? ilike(person.username, contains(name)) : undefined
	);
	const [found, total] = await Promise.all([
		db
			.select({
				id: person.id,
				username: person.username,
				photo: person.photoId,
				role: person.role,
				since: person.createdAt,
				posts: db.$count(post, and(eq(post.authorId, person.id), isShown)),
				blocked: blockColumns
			})
			.from(person)
			.leftJoin(block, isTheirBlock(now))
			.where(where)
			.orderBy(desc(person.role), asc(person.username), asc(person.id))
			.limit(rows),
		db.$count(person, where)
	]);
	const members = found.map((one) => ({ ...one, blocked: countBlock(one.role, one.blocked) }));
	return { members, total };
}

/** Whom to tell something in Second Life. */
export async function readAvatarKey(db: Database, id: string): Promise<string | undefined> {
	const [found] = await db.select({ key: person.avatarKey }).from(person).where(eq(person.id, id));
	return found?.key ?? undefined;
}

/** How many people have each role. */
export async function countRoles(db: Database): Promise<Partial<Record<Role, number>>> {
	const found = await db
		.select({ role: person.role, people: count() })
		.from(person)
		.where(isMember)
		.groupBy(person.role);
	return Object.fromEntries(found.map(({ role, people }) => [role, people]));
}

export type RoleChanged =
	| { changed: { id: string; username: string; before: Role; after: Role } }
	| { why: 'gone' | 'locked' };

/** Gives someone a role. The role of a founder is locked, theirs included. */
export async function setRole(
	db: Database,
	by: { id: string },
	id: string,
	after: Role,
	now = new Date()
): Promise<RoleChanged> {
	return db.transaction(async (step) => {
		const [found] = await step
			.select({ username: person.username, before: person.role })
			.from(person)
			.where(and(eq(person.id, id), isMember))
			.for('update');
		if (!found) return { why: 'gone' };
		const { username, before } = found;
		if (before === 'founder') return { why: 'locked' };
		if (before !== after) {
			await step.update(person).set({ role: after }).where(eq(person.id, id));
			await keepChange(step, by, { what: 'role', aboutId: id, before, after }, now);
		}
		return { changed: { id, username, before, after } };
	});
}

/** What founders chose for each role. */
export async function readChoices(db: Database): Promise<Choice[]> {
	return db.select().from(roleRight);
}

/** Switches a right of a role on or off. It counts at the next page of whoever has that role. */
export async function setRight(
	db: Database,
	by: { id: string },
	role: Role,
	right: Switched,
	has: boolean,
	now = new Date()
): Promise<void> {
	await db.transaction(async (step) => {
		const before = isSwitchedOn(role, right, await readChoices(step));
		if (before === has) return;
		await step
			.insert(roleRight)
			.values({ role, right, has })
			.onConflictDoUpdate({ target: [roleRight.role, roleRight.right], set: { has } });
		const said = (one: boolean) => (one ? 'yes' : 'no');
		const made = {
			what: 'right',
			role,
			name: right,
			before: said(before),
			after: said(has)
		} as const;
		await keepChange(step, by, made, now);
	});
}
