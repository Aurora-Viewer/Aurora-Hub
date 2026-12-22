import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uuid
} from 'drizzle-orm/pg-core';
import { KINDS, STATUSES } from '../../board.ts';

// The hub's tables. After a change here, run `npm run db:generate` and read the file it adds
// to drizzle/: the hub applies it when it starts. A change never breaks the version of the hub
// that ran before it, so that going back stays possible.

/** Where the migrations are, from the folder the hub is started in. */
export const MIGRATIONS = 'drizzle';

const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const postKind = pgEnum('post_kind', KINDS);
export const postStatus = pgEnum('post_status', STATUSES);

export const person = pgTable('person', {
	id: uuid('id').primaryKey().defaultRandom(),
	username: text('username').notNull().unique(),
	createdAt
});

export const post = pgTable(
	'post',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		kind: postKind('kind').notNull(),
		status: postStatus('status').notNull().default('new'),
		releasedIn: text('released_in'),
		title: text('title').notNull(),
		body: text('body').notNull(),
		// Empty once the account is deleted: the post stays, signed "deleted account".
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		createdAt
	},
	(table) => [
		index('post_kind_status_idx').on(table.kind, table.status),
		index('post_author_idx').on(table.authorId),
		check(
			'post_released_in_only_when_released',
			sql`${table.releasedIn} is null or ${table.status} = 'released'`
		)
	]
);

/** "Me too" on a problem, "I want this" on an idea: one per person and per post. */
export const vote = pgTable(
	'vote',
	{
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		createdAt
	},
	(table) => [
		primaryKey({ columns: [table.postId, table.personId] }),
		index('vote_person_idx').on(table.personId)
	]
);

export const comment = pgTable(
	'comment',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		body: text('body').notNull(),
		createdAt
	},
	(table) => [
		index('comment_post_idx').on(table.postId, table.createdAt),
		index('comment_author_idx').on(table.authorId)
	]
);
