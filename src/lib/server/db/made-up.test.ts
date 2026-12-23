import { eq, isNull } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { fillWithMadeUpPosts } from './made-up.ts';
import {
	blogPost,
	crash,
	epic,
	feedComment,
	feedPost,
	person,
	post,
	setting,
	task,
	test
} from './schema.ts';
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
	await db.insert(feedPost).values({ body: 'A real one', authorId: someone?.id });
	const at = new Date();
	await db
		.insert(crash)
		.values({ signature: 'a real one', kind: 'freeze', firstAt: at, lastAt: at });
	await db.insert(blogPost).values({ slug: 'a-real-one', madeBy: someone?.id });
	const wall = async () => [
		await db.$count(feedPost),
		await db.$count(feedComment),
		await db.$count(crash),
		await db.$count(blogPost)
	];
	const before = await wall();
	await db.insert(task).values({ title: 'A real task', authorId: someone?.id });
	await db.insert(test).values({ title: 'A real test', authorId: someone?.id });
	const [posts, tasks, epics, tests, people] = [
		await db.$count(post),
		await db.$count(task),
		await db.$count(epic),
		await db.$count(test),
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
	expect(await db.$count(task)).toBe(tasks);
	expect(await db.$count(epic)).toBe(epics);
	expect(await db.$count(test)).toBe(tests);
	expect(await db.$count(person, isNull(person.avatarKey))).toBe(people);
	expect(await db.$count(post, eq(post.title, 'A real one'))).toBe(1);
	expect(await wall()).toEqual(before);
	expect(await db.$count(feedPost, eq(feedPost.body, 'A real one'))).toBe(1);
	expect(await db.$count(task, eq(task.title, 'A real task'))).toBe(1);
	expect(await db.$count(blogPost, eq(blogPost.slug, 'a-real-one'))).toBe(1);
	expect(await db.$count(crash, eq(crash.signature, 'a real one'))).toBe(1);
	expect(await db.$count(test, eq(test.title, 'A real test'))).toBe(1);
}, 60_000);
