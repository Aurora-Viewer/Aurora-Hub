import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	customType,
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
import { ROLES } from '../../roles.ts';

// The hub's tables. After a change here, run `npm run db:generate` and read the file it adds
// to drizzle/: the hub applies it when it starts. A change never breaks the version of the hub
// that ran before it, so that going back stays possible.

/** Where the migrations are, from the folder the hub is started in. */
export const MIGRATIONS = 'drizzle';

/** A file, kept in the database so that one backup holds everything. */
const bytes = customType<{ data: Uint8Array }>({ dataType: () => 'bytea' });
const words = (name: string) =>
	text(name)
		.array()
		.notNull()
		.default(sql`'{}'::text[]`);
const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const postKind = pgEnum('post_kind', KINDS);
export const postStatus = pgEnum('post_status', STATUSES);
export const personRole = pgEnum('person_role', ROLES);

export const person = pgTable('person', {
	id: uuid('id').primaryKey().defaultRandom(),
	// Who they are in Second Life. Never sent to a browser. Made-up people have none.
	avatarKey: uuid('avatar_key').unique(),
	// Their name in Second Life when they last signed in. It can change there.
	username: text('username').notNull(),
	role: personRole('role').notNull().default('resident'),
	createdAt
});

/** One browser someone is signed in with. It keeps a secret, and this is its fingerprint. */
export const session = pgTable(
	'session',
	{
		tokenHash: text('token_hash').primaryKey(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		createdAt,
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [index('session_person_idx').on(table.personId)]
);

/** A code said in Second Life: src/lib/server/sign-in/codes.ts. Gone after a day. */
export const signInCode = pgTable(
	'sign_in_code',
	{
		ticketHash: text('ticket_hash').primaryKey(),
		codeHash: text('code_hash').notNull(),
		avatarKey: uuid('avatar_key').notNull(),
		username: text('username').notNull(),
		triesLeft: integer('tries_left').notNull(),
		createdAt,
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		usedAt: timestamp('used_at', { withTimezone: true })
	},
	(table) => [index('sign_in_code_avatar_idx').on(table.avatarKey, table.createdAt)]
);

/** What a founder sets for the whole hub. */
export const setting = pgTable('setting', {
	name: text('name').primaryKey(),
	value: text('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const post = pgTable(
	'post',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		kind: postKind('kind').notNull(),
		status: postStatus('status').notNull().default('new'),
		releasedIn: text('released_in'),
		title: text('title').notNull(),
		// Markdown, like every longer text people write: src/lib/writing.
		body: text('body').notNull(),
		// A problem: how to see it too, and what "Help > About" says. An idea: why it would help.
		steps: text('steps'),
		viewer: text('viewer'),
		why: text('why'),
		// What finds the posts that say the same thing: src/lib/server/similar.ts.
		titleWords: words('title_words'),
		bodyWords: words('body_words'),
		// Empty once the account is deleted: the post stays, signed "deleted account".
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		createdAt
	},
	(table) => [
		index('post_kind_status_idx').on(table.kind, table.status),
		index('post_author_idx').on(table.authorId),
		index('post_title_words_idx').using('gin', table.titleWords),
		index('post_body_words_idx').using('gin', table.bodyWords),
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

/**
 * The star. Someone is told about the posts they wrote or voted for: a row here is there only when
 * they chose otherwise, to follow another post or to hear no more of one of theirs.
 */
export const follow = pgTable(
	'follow',
	{
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		wanted: boolean('wanted').notNull(),
		createdAt
	},
	(table) => [
		primaryKey({ columns: [table.postId, table.personId] }),
		index('follow_person_idx').on(table.personId)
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
		createdAt,
		editedAt: timestamp('edited_at', { withTimezone: true }),
		// Its author can put it back for a while: src/lib/server/comments.ts. Then the row goes.
		removedAt: timestamp('removed_at', { withTimezone: true })
	},
	(table) => [
		index('comment_post_idx').on(table.postId, table.createdAt),
		index('comment_author_idx').on(table.authorId)
	]
);

/** A picture of a post or of a comment, made again by the hub: src/lib/server/pictures.ts. */
export const picture = pgTable(
	'picture',
	{
		// Nobody can guess the address of one.
		id: uuid('id').primaryKey().defaultRandom(),
		postId: integer('post_id').references(() => post.id, { onDelete: 'cascade' }),
		commentId: integer('comment_id').references(() => comment.id, { onDelete: 'cascade' }),
		/** Its place among the pictures of the same text. */
		place: integer('place').notNull(),
		adult: boolean('adult').notNull().default(false),
		width: integer('width').notNull(),
		height: integer('height').notNull(),
		large: bytes('large').notNull(),
		small: bytes('small').notNull(),
		blurred: bytes('blurred').notNull(),
		createdAt
	},
	(table) => [
		index('picture_post_idx').on(table.postId),
		index('picture_comment_idx').on(table.commentId),
		check('picture_of_one_text', sql`num_nonnulls(${table.postId}, ${table.commentId}) = 1`)
	]
);
