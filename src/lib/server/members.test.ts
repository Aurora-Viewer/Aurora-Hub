import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readMemberSearch, writeMemberSearch, type MemberSearch } from '../members.ts';
import { can, rightsOf, type Role } from '../roles.ts';
import { readActivity } from './activity.ts';
import type { Database } from './db/index.ts';
import { change, person, post, roleRight } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { countRoles, readChoices, readMembers, setRight, setRole } from './members.ts';
import { addPost } from './posting.ts';
import { openSession, readSession } from './sign-in/sessions.ts';

let db: Database;
let founder: { id: string };

async function join(username: string, role: Role = 'resident') {
	const token = await openSession(db, { key: randomUUID(), username }, { role });
	const who = (await readSession(db, token))?.person;
	if (!who) throw new Error('Not signed in');
	return { ...who, token };
}

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(change);
	await db.delete(roleRight);
	await db.delete(person).where(eq(person.role, 'founder'));
	for (const { id } of (await readMembers(db, { text: '', role: undefined, rows: 400 })).members) {
		await db.delete(person).where(eq(person.id, id));
	}
	founder = await join('ada.stone', 'founder');
});

const names = async (search: Partial<MemberSearch> = {}) =>
	(await readMembers(db, { text: '', role: undefined, rows: 20, ...search })).members.map(
		({ username }) => username
	);

describe('the list of members', () => {
	it('has the team first, then everyone by name, and no made-up people', async () => {
		await join('zoe.reed');
		await join('bo.field');
		await join('mia.lake', 'moderator');
		expect(await names()).toEqual(['ada.stone', 'mia.lake', 'bo.field', 'zoe.reed']);
		expect(await countRoles(db)).toEqual({ founder: 1, moderator: 1, resident: 2 });
	});

	it('is searched by a part of the name, typed as people say it', async () => {
		await join('nova.wren');
		await join('novak');
		await join('x_1');
		await join('xa1');
		expect(await names({ text: 'Nova Wren' })).toEqual(['nova.wren']);
		expect(await names({ text: 'NOVA' })).toEqual(['nova.wren', 'novak']);
		// Not "any letter".
		expect(await names({ text: 'x_1' })).toEqual(['x_1']);
		expect(await names({ text: 'nova', role: 'moderator' })).toEqual([]);
	});

	it('says how many posts everyone can read, and how long the list is', async () => {
		const nova = await join('nova.wren');
		const written = { kind: 'idea' as const, body: 'x', steps: '', viewer: '', why: '' };
		await addPost(db, nova.id, { ...written, title: 'One' }, []);
		await addPost(db, nova.id, { ...written, title: 'Two' }, []);
		await addPost(db, nova.id, { ...written, title: 'Waits' }, [], { held: true });
		const { members, total } = await readMembers(db, { text: '', role: undefined, rows: 1 });
		expect(members).toHaveLength(1);
		expect(total).toBe(2);
		const found = await readMembers(db, { text: 'nova', role: undefined, rows: 20 });
		expect(found.members).toMatchObject([{ username: 'nova.wren', posts: 2 }]);
		await db.delete(post).where(eq(post.authorId, nova.id));
	});
});

describe('a role', () => {
	it('counts at once, and is in the activity log', async () => {
		const nova = await join('nova.wren');
		expect(await setRole(db, founder, nova.id, 'moderator')).toMatchObject({
			changed: { username: 'nova.wren', before: 'resident', after: 'moderator' }
		});
		expect((await readSession(db, nova.token))?.person).toMatchObject({
			role: 'moderator',
			rights: rightsOf('moderator')
		});
		expect((await readActivity(db, 1)).rows).toMatchObject([
			{
				who: 'ada.stone',
				deed: { is: 'role', username: 'nova.wren', before: 'resident', after: 'moderator' }
			}
		]);
		// The same again changes nothing.
		await setRole(db, founder, nova.id, 'moderator');
		expect(await db.$count(change)).toBe(1);
	});

	it('of a founder is locked, theirs included', async () => {
		const nova = await join('nova.wren');
		await setRole(db, founder, nova.id, 'founder');
		expect(await setRole(db, founder, nova.id, 'resident')).toEqual({ why: 'locked' });
		expect(await setRole(db, founder, founder.id, 'manager')).toEqual({ why: 'locked' });
		expect(await countRoles(db)).toEqual({ founder: 2 });
	});

	it('is not given to someone who left, nor to someone made up', async () => {
		expect(await setRole(db, founder, randomUUID(), 'qa')).toEqual({ why: 'gone' });
		const [madeUp] = await db.insert(person).values({ username: 'made.up' }).returning();
		expect(await setRole(db, founder, madeUp?.id ?? '', 'qa')).toEqual({ why: 'gone' });
	});
});

describe('a right of a role', () => {
	it('counts at once for who has that role, and is in the activity log', async () => {
		const mia = await join('mia.lake', 'community');
		const may = async () => can((await readSession(db, mia.token))?.person, 'merge-duplicates');
		expect(await may()).toBe(false);
		await setRight(db, founder, 'community', 'merge-duplicates', true);
		expect(await may()).toBe(true);
		await setRight(db, founder, 'community', 'moderation', false);
		expect(await may()).toBe(false);
		expect((await readActivity(db, 2)).rows.map(({ deed }) => deed)).toEqual([
			{ is: 'right', role: 'community', right: 'moderation', has: false },
			{ is: 'right', role: 'community', right: 'merge-duplicates', has: true }
		]);
	});

	it('that is already so changes nothing', async () => {
		await setRight(db, founder, 'moderator', 'moderation', true);
		expect(await readChoices(db)).toEqual([]);
		expect(await db.$count(change)).toBe(0);
	});
});

it('the address of the list leaves out what is odd', () => {
	const read = (query: string) => readMemberSearch(new URLSearchParams(query));
	expect(read('q=%20nova%20&role=qa&rows=40')).toEqual({ text: 'nova', role: 'qa', rows: 40 });
	expect(read('role=king&rows=-3')).toEqual({ text: '', role: undefined, rows: 20 });
	expect(writeMemberSearch(read('q=nova&role=qa&rows=40'))).toBe('q=nova&role=qa&rows=40');
	expect(writeMemberSearch(read('rows=20'))).toBe('');
});
