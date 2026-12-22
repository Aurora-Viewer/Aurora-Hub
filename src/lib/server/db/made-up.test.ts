import { eq, isNull } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { fillWithMadeUpPosts } from './made-up.ts';
import { person, post, setting } from './schema.ts';
import { openForTests } from './testing.ts';

it('new made-up posts take the place of the old ones, and nothing else', async () => {
	const db = await openForTests();
	const [someone] = await db
		.insert(person)
		.values({ username: 'real.person', avatarKey: '00000000-0000-4000-8000-000000000001' })
		.returning({ id: person.id });
	await db
		.insert(post)
		.values({ kind: 'idea', title: 'A real one', body: 'x', authorId: someone?.id });
	const [posts, people] = [
		await db.$count(post),
		await db.$count(person, isNull(person.avatarKey))
	];

	// The same edition: the hub only started again.
	const [oldest] = await db.select({ id: post.id }).from(post).orderBy(post.id).limit(1);
	await fillWithMadeUpPosts(db);
	expect(await db.$count(post, eq(post.id, oldest?.id ?? 0))).toBe(1);

	await db.update(setting).set({ value: 'older' }).where(eq(setting.name, 'made-up-posts'));
	await fillWithMadeUpPosts(db);
	expect(await db.$count(post, eq(post.id, oldest?.id ?? 0))).toBe(0);
	expect(await db.$count(post)).toBe(posts);
	expect(await db.$count(person, isNull(person.avatarKey))).toBe(people);
	expect(await db.$count(post, eq(post.title, 'A real one'))).toBe(1);
}, 60_000);
