import { sql } from 'drizzle-orm';
import {
	bigint,
	boolean,
	check,
	customType,
	date,
	foreignKey,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid,
	type AnyPgColumn
} from 'drizzle-orm/pg-core';
import { CHANGES } from '../../activity.ts';
import { ARCHIVED_COLUMNS, type ArchivedComment } from '../../archive.ts';
import { BLOG_KINDS } from '../../blog.ts';
import { HIDDEN, KINDS, SOURCES, STATUSES } from '../../board.ts';
import { EVENT_KINDS } from '../../calendar.ts';
import { COUNTED, CRASH_DECISIONS, CRASH_KINDS } from '../../crashes.ts';
import { LABEL_COLOURS } from '../../labels.ts';
import { DECISIONS } from '../../moderation.ts';
import { MARKS } from '../../progress.ts';
import { CHECKS, PULL_STATES, REVIEWS } from '../../pulls.ts';
import type { Repeat } from '../../repeat.ts';
import { FAULTS } from '../../reports.ts';
import { TOPICS } from '../../requests.ts';
import { ROLES } from '../../roles.ts';
import { COLUMNS, PRIORITIES } from '../../tasks.ts';
import { TEST_GROUPS, VERDICTS } from '../../tests.ts';
import { WORK } from '../../work.ts';
import { LOCALES } from '../../i18n/index.ts';
import { DEVICES } from '../sign-in/device.ts';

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
/** The agent that did it for them, as its owner named its token: src/lib/server/api. */
const via = () => text('via');

export const postKind = pgEnum('post_kind', KINDS);
export const postStatus = pgEnum('post_status', STATUSES);
export const postHidden = pgEnum('post_hidden', HIDDEN);
export const decisionWhat = pgEnum('decision_what', DECISIONS);
export const personRole = pgEnum('person_role', ROLES);

export const person = pgTable('person', {
	id: uuid('id').primaryKey().defaultRandom(),
	// Who they are in Second Life. Never sent to a browser. Made-up people have none.
	avatarKey: uuid('avatar_key').unique(),
	// Their name in Second Life when they last signed in. It can change there.
	username: text('username').notNull(),
	role: personRole('role').notNull().default('resident'),
	// The day their account was made in Second Life, and whether it has payment info on file. Empty
	// when the object in Second Life did not say: src/lib/server/moderation.ts.
	born: date('born'),
	paymentInfo: boolean('payment_info'),
	/** Their photo. Without one, the first letter of their name takes its place. */
	photoId: uuid('photo_id').references((): AnyPgColumn => photo.id, { onDelete: 'set null' }),
	/** Pictures with adult content are not blurred for them. */
	showAdult: boolean('show_adult').notNull().default(false),
	/** The language they last read the hub in. */
	locale: text('locale', { enum: LOCALES }),
	// "Mark all as read" in the bell: src/lib/server/bell.ts.
	allReadAt: timestamp('all_read_at', { withTimezone: true }),
	/** They want the news in Second Life too: src/lib/server/chat-news.ts. */
	chatNews: boolean('chat_news').notNull().default(true),
	/** The news that came until then was said there, or did not need to be. */
	toldUntil: timestamp('told_until', { withTimezone: true }).notNull().defaultNow(),
	/** The last message they got. */
	toldAt: timestamp('told_at', { withTimezone: true }),
	createdAt
});

/** A photo someone sent, made again by the hub: src/lib/server/photos.ts. */
export const photo = pgTable(
	'photo',
	{
		// Nobody can guess the address of one.
		id: uuid('id').primaryKey().defaultRandom(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		file: bytes('file').notNull(),
		createdAt,
		/** Another one took its place, or none did. It stays a while for Undo, then it goes. */
		unusedSince: timestamp('unused_since', { withTimezone: true })
	},
	(table) => [index('photo_person_idx').on(table.personId)]
);

/**
 * The GitHub account of someone, once they linked it. GitHub said which one it is, and the hub kept
 * nothing that lets it act there: src/lib/server/github/account.ts.
 */
export const githubAccount = pgTable('github_account', {
	personId: uuid('person_id')
		.primaryKey()
		.references(() => person.id, { onDelete: 'cascade' }),
	/** Its number there. Its name can change. */
	githubId: bigint('github_id', { mode: 'number' }).notNull().unique(),
	login: text('login').notNull(),
	/** Locked, and only for who answers reviews: what lets the hub write there in their name. */
	keys: text('keys'),
	/** When they last looked at their pull requests on the hub. */
	readAt: timestamp('read_at', { withTimezone: true }),
	createdAt
});

/** A pull request of someone who linked their account, as GitHub last said it was. */
export const pull = pgTable(
	'pull',
	{
		/** "Aurora-Viewer/Aurora-Viewer". */
		project: text('project').notNull(),
		number: integer('number').notNull(),
		// Whoever wrote it. The hub forgets it when they unlink their account.
		personId: uuid('person_id')
			.notNull()
			.references(() => githubAccount.personId, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		state: text('state', { enum: PULL_STATES }).notNull(),
		draft: boolean('draft').notNull(),
		queued: boolean('queued').notNull(),
		conflict: boolean('conflict').notNull(),
		checks: text('checks', { enum: CHECKS }).notNull(),
		labels: words('labels'),
		/** The last commit. */
		head: text('head').notNull(),
		additions: integer('additions').notNull(),
		deletions: integer('deletions').notNull(),
		files: integer('files').notNull(),
		/** The first one of its author in this project. */
		first: boolean('first').notNull(),
		/** It changes a file that has an owner, and the commit and the list of owners that said so. */
		locked: boolean('locked').notNull(),
		lockedFor: text('locked_for').notNull(),
		/** The last review that says yes or no, from someone who may write in the project. */
		review: text('review', { enum: REVIEWS }),
		/** The number and the name of who wrote it, there. */
		reviewerId: bigint('reviewer_id', { mode: 'number' }),
		reviewer: text('reviewer'),
		reviewText: text('review_text'),
		reviewHead: text('review_head'),
		reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
		/** When it was merged or closed. */
		endedAt: timestamp('ended_at', { withTimezone: true })
	},
	(table) => [
		primaryKey({ columns: [table.project, table.number] }),
		index('pull_person_idx').on(table.personId)
	]
);

/** Its author asked the team to look at a pull request, and what the team answered from the hub. */
export const reviewRequest = pgTable(
	'review_request',
	{
		project: text('project').notNull(),
		number: integer('number').notNull(),
		message: text('message'),
		answer: text('answer', { enum: REVIEWS }),
		answerText: text('answer_text'),
		/** The commit that was read. */
		answerHead: text('answer_head'),
		// Empty once their account is deleted.
		answeredBy: uuid('answered_by').references(() => person.id, { onDelete: 'set null' }),
		answeredAt: timestamp('answered_at', { withTimezone: true }),
		createdAt
	},
	(table) => [
		primaryKey({ columns: [table.project, table.number] }),
		foreignKey({
			columns: [table.project, table.number],
			foreignColumns: [pull.project, pull.number]
		}).onDelete('cascade')
	]
);

/** One browser someone is signed in with. It keeps a secret, and this is its fingerprint. */
export const session = pgTable(
	'session',
	{
		tokenHash: text('token_hash').primaryKey(),
		// What their list of devices calls it: the fingerprint never leaves the server.
		id: uuid('id').notNull().unique().defaultRandom(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		// Empty when nothing says it: src/lib/server/sign-in/device.ts.
		device: text('device', { enum: DEVICES }),
		browser: text('browser'),
		system: text('system'),
		/** Where it was when it signed in, in two letters. */
		country: text('country'),
		createdAt,
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [index('session_person_idx').on(table.personId)]
);

/** What an agent signs in with, for the person it works for: src/lib/server/api/tokens.ts. */
export const agentToken = pgTable(
	'agent_token',
	{
		tokenHash: text('token_hash').primaryKey(),
		// What their list of tokens calls it: the fingerprint never leaves the server.
		id: uuid('id').notNull().unique().defaultRandom(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		/** What its owner calls the agent. It shows beside what the agent does. */
		name: text('name').notNull(),
		/** It can change things, for as long as its owner may. */
		writes: boolean('writes').notNull(),
		createdAt,
		endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
		lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
		// Its owner can start it again for a while. Then the row goes.
		stoppedAt: timestamp('stopped_at', { withTimezone: true })
	},
	(table) => [index('agent_token_person_idx').on(table.personId)]
);

/** A code said in Second Life: src/lib/server/sign-in/codes.ts. Gone after a day. */
export const signInCode = pgTable(
	'sign_in_code',
	{
		ticketHash: text('ticket_hash').primaryKey(),
		codeHash: text('code_hash').notNull(),
		/** The browser that asked, when this avatar signed in there before. Empty: it can be anyone. */
		browserHash: text('browser_hash'),
		avatarKey: uuid('avatar_key').notNull(),
		username: text('username').notNull(),
		born: date('born'),
		paymentInfo: boolean('payment_info'),
		triesLeft: integer('tries_left').notNull(),
		createdAt,
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		usedAt: timestamp('used_at', { withTimezone: true })
	},
	(table) => [index('sign_in_code_avatar_idx').on(table.avatarKey, table.createdAt)]
);

/**
 * Where someone signed in before. Those browsers have codes of their own, that nobody else can use up:
 * src/lib/server/sign-in/codes.ts.
 */
/** Someone who only reads for a while: src/lib/server/blocks.ts. */
export const block = pgTable(
	'block',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** Nobody once they delete their account. */
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		// Of their avatar's key, for the same avatar that comes back with a new account. Made-up people
		// have none.
		avatarHash: text('avatar_hash'),
		/** Why, as they read it. */
		fault: text('fault', { enum: FAULTS }).notNull(),
		words: text('words'),
		/** It ends by itself. Without it, someone has to end it. */
		until: timestamp('until', { withTimezone: true }),
		byId: uuid('by_id').references(() => person.id, { onDelete: 'set null' }),
		/** What they wrote, and the comment when it was one. */
		postId: integer('post_id').references(() => post.id, { onDelete: 'set null' }),
		commentId: integer('comment_id').references(() => comment.id, { onDelete: 'set null' }),
		createdAt,
		/** Someone ended it before its time. */
		endedAt: timestamp('ended_at', { withTimezone: true }),
		endedBy: uuid('ended_by').references(() => person.id, { onDelete: 'set null' })
	},
	(table) => [
		index('block_person_idx').on(table.personId),
		index('block_avatar_idx').on(table.avatarHash)
	]
);

export const knownBrowser = pgTable(
	'known_browser',
	{
		// Of the browser and the avatar together: nothing here says that two avatars share a browser.
		browserHash: text('browser_hash').primaryKey(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull()
	},
	(table) => [index('known_browser_person_idx').on(table.personId)]
);

/** What a founder sets for the whole hub. */
export const setting = pgTable('setting', {
	name: text('name').primaryKey(),
	value: text('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

/** What the AI cost in a month, in millionths of a dollar: src/lib/server/ai/connection.ts. */
export const aiMonth = pgTable('ai_month', {
	/** "2026-12", by the clock of Greenwich. */
	month: text('month').primaryKey(),
	spent: bigint('spent', { mode: 'number' }).notNull(),
	asked: integer('asked').notNull()
});

/** A right a founder switched on or off for a role: src/lib/roles.ts has the others. */
export const roleRight = pgTable(
	'role_right',
	{
		role: personRole('role').notNull(),
		right: text('right').notNull(),
		has: boolean('has').notNull()
	},
	(table) => [primaryKey({ columns: [table.role, table.right] })]
);

/** What the founders changed, and the photos the team removed: src/lib/server/activity.ts. */
export const change = pgTable(
	'change',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** Someone's role, a right of a role, a setting of the hub, someone's photo, or a label. */
		what: text('what', { enum: CHANGES }).notNull(),
		// Whose role or photo it was. Empty once their account is deleted.
		aboutId: uuid('about_id').references(() => person.id, { onDelete: 'set null' }),
		/** The role that has the right. */
		role: personRole('role'),
		/** The right, the setting, or the label. */
		name: text('name'),
		before: text('before').notNull(),
		after: text('after').notNull(),
		// Who changed it.
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		via: via(),
		createdAt
	},
	(table) => [
		index('change_about_idx').on(table.aboutId),
		index('change_person_idx').on(table.personId)
	]
);

/**
 * What was written on a board before the hub, and came with the import (docs/SPEC.md, section 12). It
 * has no author, and no name: only where it comes from.
 */
const broughtFrom = () => ({
	source: text('source', { enum: SOURCES }),
	/** Its number there: an old address finds it, and it never comes twice. */
	sourceNumber: bigint('source_number', { mode: 'number' }),
	/** Someone of the team wrote it there. */
	byTeam: boolean('by_team').notNull().default(false),
	/** The number of the GitHub account that wrote it there: who links it here gets it back. */
	sourceAccount: bigint('source_account', { mode: 'number' })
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
		/** Why the lists do not have it. Empty for a post like any other: src/lib/server/moderation.ts. */
		hidden: postHidden('hidden'),
		/** The post that has its votes and its comments, once merged. */
		mergedInto: integer('merged_into').references((): AnyPgColumn => post.id, {
			onDelete: 'set null'
		}),
		/** When its author last changed it: posting.ts. */
		editedAt: timestamp('edited_at', { withTimezone: true }),
		...broughtFrom(),
		/** The votes it had there. Nobody knows any more whose they were: they are only counted. */
		oldVotes: integer('old_votes').notNull().default(0),
		createdAt
	},
	(table) => [
		uniqueIndex('post_source_idx').on(table.source, table.sourceNumber),
		index('post_kind_status_idx').on(table.kind, table.status),
		index('post_hidden_idx')
			.on(table.hidden, table.createdAt)
			.where(sql`${table.hidden} is not null`),
		index('post_merged_into_idx').on(table.mergedInto),
		check(
			'post_merged_is_hidden',
			sql`${table.mergedInto} is null or ${table.hidden} is not distinct from 'merged'`
		),
		index('post_author_idx').on(table.authorId),
		index('post_title_words_idx').using('gin', table.titleWords),
		index('post_body_words_idx').using('gin', table.bodyWords),
		check(
			'post_released_in_only_when_released',
			sql`${table.releasedIn} is null or ${table.status} = 'released'`
		)
	]
);

/**
 * What the team did with a post, the oldest first: src/lib/server/steps.ts. A step gives the post a
 * status, or says how it goes in plain words. The progress of a post and the bell are read from it,
 * so that taking a step back takes its news back too.
 */
export const postStep = pgTable(
	'post_step',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		/** The status from then on. Empty for an update in plain words. */
		status: postStatus('status'),
		releasedIn: text('released_in'),
		/** The update, or why a post is not planned: everyone reads it. */
		text: text('text'),
		/** What GitHub says between two statuses. The page has words of its own for it. */
		mark: text('mark', { enum: MARKS }),
		// Who did it in the team. Residents never see it.
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		via: via(),
		/** Nobody did it: the work moved on GitHub. */
		byGitHub: boolean('by_github').notNull().default(false),
		createdAt
	},
	(table) => [
		index('post_step_post_idx').on(table.postId, table.createdAt),
		index('post_step_person_idx').on(table.personId),
		check('post_step_says_something', sql`num_nonnulls(${table.status}, ${table.text}) > 0`),
		check(
			'post_step_not_planned_says_why',
			sql`${table.status} is distinct from 'declined' or ${table.text} is not null`
		),
		check(
			'post_step_released_in_only_when_released',
			sql`${table.releasedIn} is null or ${table.status} = 'released'`
		)
	]
);

/** What the hub still has to tell GitHub about an issue: src/lib/server/github/issues.ts. */
export const WANTED = ['open', 'done', 'dropped', 'declined', 'merged'] as const;

/** How far the work on an issue is. "dropped" is closed without being done. */
export const STAGES = ['waiting', 'working', 'approved', 'done', 'dropped'] as const;

/** The issue of a post, a task or an epic on GitHub: one at most for each. */
export const issue = pgTable(
	'issue',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		postId: integer('post_id')
			.unique()
			.references(() => post.id, { onDelete: 'cascade' }),
		taskId: integer('task_id')
			.unique()
			.references((): AnyPgColumn => task.id, { onDelete: 'cascade' }),
		epicId: integer('epic_id')
			.unique()
			.references((): AnyPgColumn => epic.id, { onDelete: 'cascade' }),
		/** "Aurora-Viewer/Aurora-Viewer". */
		project: text('project').notNull(),
		/** Empty until GitHub made it. */
		number: integer('number'),
		/** The issue of its epic, that the hub put it under. */
		parent: integer('parent'),
		/** Taken back by who asked for it: nothing goes along with it until someone asks again. */
		undone: boolean('undone').notNull().default(false),
		/** The hub asked for it. If not, it was there before, and someone linked it. */
		made: boolean('made').notNull(),
		/** How it was when GitHub last said it. */
		open: boolean('open').notNull().default(true),
		/** How far the work was: src/lib/server/github/follow.ts. Empty until the hub looked. */
		stage: text('stage', { enum: STAGES }),
		/** Someone closed it on GitHub as not planned, and nobody said why on the hub since. */
		unexplained: boolean('unexplained').notNull().default(false),
		/** The change that closed it, and the last release that was looked at for it. */
		commit: text('commit'),
		comparedAt: timestamp('compared_at', { withTimezone: true }),
		/** Empty when GitHub knows it all. */
		wanted: text('wanted', { enum: WANTED }),
		triedAt: timestamp('tried_at', { withTimezone: true }),
		/** The labels it had when GitHub last said it, of those the hub knows, in the order of A to Z. */
		labels: words('labels'),
		/** The linked GitHub account that had it when GitHub last said it, for who holds the post. */
		assignee: bigint('assignee', { mode: 'number' }),
		/** A founder started it during a bugfix freeze, without one of its labels. */
		anyway: boolean('anyway').notNull().default(false),
		/** GitHub said no, the last time. */
		refused: boolean('refused').notNull().default(false),
		// Who asked for it, or linked it.
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		via: via(),
		createdAt
	},
	(table) => [
		uniqueIndex('issue_number_idx').on(table.project, table.number),
		index('issue_wanted_idx')
			.on(table.createdAt)
			.where(sql`${table.wanted} is not null`),
		index('issue_person_idx').on(table.personId),
		check(
			'issue_of_one_thing',
			sql`num_nonnulls(${table.postId}, ${table.taskId}, ${table.epicId}) = 1`
		)
	]
);

/** The labels of the team's work: src/lib/labels.ts. The first ones come with the hub, in drizzle/. */
export const label = pgTable('label', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	/** The same as on GitHub. */
	name: text('name').notNull().unique(),
	colour: text('colour', { enum: LABEL_COLOURS }).notNull(),
	/** What kind of work it is, and not what part of Aurora it is about. */
	isKind: boolean('is_kind').notNull().default(false),
	/** The posts that have it can start during a bugfix freeze. */
	inFreeze: boolean('in_freeze').notNull().default(false),
	createdAt
});

export const postLabel = pgTable(
	'post_label',
	{
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		labelId: integer('label_id')
			.notNull()
			.references(() => label.id, { onDelete: 'cascade' })
	},
	(table) => [
		primaryKey({ columns: [table.postId, table.labelId] }),
		index('post_label_label_idx').on(table.labelId)
	]
);

/** When someone last read a post that had news for them. */
export const lastRead = pgTable(
	'last_read',
	{
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		at: timestamp('at', { withTimezone: true }).notNull()
	},
	(table) => [
		primaryKey({ columns: [table.postId, table.personId] }),
		index('last_read_person_idx').on(table.personId)
	]
);

/** The post it came from with a merge, so that Undo finds it again. */
const cameFrom = () =>
	integer('came_from').references((): AnyPgColumn => post.id, { onDelete: 'set null' });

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
		cameFrom: cameFrom(),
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
		cameFrom: cameFrom(),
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
		via: via(),
		body: text('body').notNull(),
		cameFrom: cameFrom(),
		/** The team asks everyone: src/lib/server/comments.ts. */
		question: boolean('question').notNull().default(false),
		// An answer whose question is gone is a comment like the others.
		answerTo: integer('answer_to').references((): AnyPgColumn => comment.id, {
			onDelete: 'set null'
		}),
		/** The team said "This helps". */
		helpedAt: timestamp('helped_at', { withTimezone: true }),
		/** A moderator hid it: only its author and the moderators see it. src/lib/server/hiding.ts. */
		hiddenAt: timestamp('hidden_at', { withTimezone: true }),
		createdAt,
		editedAt: timestamp('edited_at', { withTimezone: true }),
		// Its author can put it back for a while: src/lib/server/comments.ts. Then the row goes.
		removedAt: timestamp('removed_at', { withTimezone: true }),
		...broughtFrom()
	},
	(table) => [
		uniqueIndex('comment_source_idx').on(table.source, table.sourceNumber),
		index('comment_post_idx').on(table.postId, table.createdAt),
		index('comment_author_idx').on(table.authorId),
		index('comment_answer_idx').on(table.answerTo)
	]
);

/** A picture of something people wrote, made again by the hub: src/lib/server/pictures.ts. */
export const picture = pgTable(
	'picture',
	{
		// Nobody can guess the address of one.
		id: uuid('id').primaryKey().defaultRandom(),
		postId: integer('post_id').references(() => post.id, { onDelete: 'cascade' }),
		commentId: integer('comment_id').references(() => comment.id, { onDelete: 'cascade' }),
		/** Said in private: only src/lib/server/requests.ts reads those. */
		messageId: integer('message_id').references((): AnyPgColumn => message.id, {
			onDelete: 'cascade'
		}),
		/** For the team only: src/lib/server/tasks.ts reads those of a task and of its comments. */
		taskId: integer('task_id').references((): AnyPgColumn => task.id, { onDelete: 'cascade' }),
		taskCommentId: integer('task_comment_id').references((): AnyPgColumn => taskComment.id, {
			onDelete: 'cascade'
		}),
		/** On the wall of the team: only src/lib/server/feed.ts reads those. */
		feedPostId: integer('feed_post_id').references((): AnyPgColumn => feedPost.id, {
			onDelete: 'cascade'
		}),
		/** Of an answer to a test: only src/lib/server/tests.ts reads those. */
		testAnswerId: integer('test_answer_id').references((): AnyPgColumn => testAnswer.id, {
			onDelete: 'cascade'
		}),
		/** In a post of the blog: src/lib/server/blog/site.ts says when everyone sees it. */
		blogPostId: integer('blog_post_id').references((): AnyPgColumn => blogPost.id, {
			onDelete: 'cascade'
		}),
		/** Its place among the pictures of the same text. */
		place: integer('place').notNull(),
		adult: boolean('adult').notNull().default(false),
		width: integer('width').notNull(),
		height: integer('height').notNull(),
		large: bytes('large').notNull(),
		small: bytes('small').notNull(),
		blurred: bytes('blurred').notNull(),
		/** The AI says that it is for adults, and its author did not: ai/look.ts. A moderator decides. */
		looksAdult: boolean('looks_adult').notNull().default(false),
		createdAt
	},
	(table) => [
		index('picture_post_idx').on(table.postId),
		index('picture_comment_idx').on(table.commentId),
		index('picture_message_idx').on(table.messageId),
		index('picture_task_idx').on(table.taskId),
		index('picture_task_comment_idx').on(table.taskCommentId),
		index('picture_feed_post_idx').on(table.feedPostId),
		index('picture_test_answer_idx').on(table.testAnswerId),
		index('picture_blog_post_idx').on(table.blogPostId),
		check(
			'picture_of_one_text',
			sql`num_nonnulls(${table.postId}, ${table.commentId}, ${table.messageId}, ${table.taskId}, ${table.taskCommentId}, ${table.feedPostId}, ${table.testAnswerId}, ${table.blogPostId}) = 1`
		)
	]
);

/** Two posts that may say the same thing. The team says whether they do: moderation.ts. */
export const lookAlike = pgTable(
	'look_alike',
	{
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		otherId: integer('other_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		/** The closest first. */
		place: integer('place').notNull(),
		/** The words both have, as the first one says them. */
		shared: words('shared'),
		/** What both say, when the AI found it. */
		why: text('why'),
		createdAt
	},
	(table) => [
		primaryKey({ columns: [table.postId, table.otherId] }),
		index('look_alike_other_idx').on(table.otherId)
	]
);

/**
 * The one look of the AI at a post: src/lib/server/ai/look.ts. Only the team ever gets what it says.
 * A post that nobody looked at has none.
 */
export const aiLook = pgTable('ai_look', {
	postId: integer('post_id')
		.primaryKey()
		.references(() => post.id, { onDelete: 'cascade' }),
	/** How many times the hub asked, and when it last did. */
	tries: integer('tries').notNull().default(0),
	triedAt: timestamp('tried_at', { withTimezone: true }),
	/** It said what it sees. */
	lookedAt: timestamp('looked_at', { withTimezone: true }),
	/** It said which posts are the same: look_alike has them. */
	comparedAt: timestamp('compared_at', { withTimezone: true }),
	/** One from before the hub: the posts it was compared with, so that no pair is paid for twice. */
	comparedWith: integer('compared_with').array(),
	/** Why it may be spam. */
	spam: text('spam'),
	/** The post in English, when it is in another language. */
	title: text('title'),
	body: text('body'),
	steps: text('steps'),
	why: text('why')
});

/** What a moderator decided about a post or a comment. One that was taken back stays, for the activity log. */
export const decision = pgTable(
	'decision',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		what: decisionWhat('what').notNull(),
		/** The post it was merged into, or kept apart from. */
		otherId: integer('other_id').references(() => post.id, { onDelete: 'cascade' }),
		/** The comment a merge made of the text of the post, or the one that is hidden or shown again. */
		commentId: integer('comment_id').references(() => comment.id, { onDelete: 'set null' }),
		/** The picture that is for adults, or is not. */
		pictureId: uuid('picture_id').references(() => picture.id, { onDelete: 'set null' }),
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		createdAt,
		undoneAt: timestamp('undone_at', { withTimezone: true })
	},
	(table) => [
		index('decision_post_idx').on(table.postId),
		index('decision_other_idx').on(table.otherId),
		index('decision_comment_idx').on(table.commentId),
		index('decision_picture_idx').on(table.pictureId),
		index('decision_person_idx').on(table.personId),
		check(
			'decision_about_two_posts',
			sql`(${table.what} in ('merge', 'separate')) = (${table.otherId} is not null)`
		)
	]
);

/** What someone told the moderators about a post or a comment: src/lib/server/reports.ts. */
export const report = pgTable(
	'report',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** A post, or else a comment. */
		postId: integer('post_id').references(() => post.id, { onDelete: 'cascade' }),
		commentId: integer('comment_id').references(() => comment.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		fault: text('fault', { enum: FAULTS }).notNull(),
		words: text('words'),
		/** What answered it. Once that is undone, it waits again. */
		decisionId: integer('decision_id').references(() => decision.id, { onDelete: 'set null' }),
		/** The text changed since that answer: the same person can report it again. */
		outdated: boolean('outdated').notNull().default(false),
		createdAt
	},
	(table) => [
		uniqueIndex('report_post_idx').on(table.postId, table.personId),
		uniqueIndex('report_comment_idx').on(table.commentId, table.personId),
		index('report_person_idx').on(table.personId),
		index('report_decision_idx').on(table.decisionId),
		check('report_about_one_thing', sql`num_nonnulls(${table.postId}, ${table.commentId}) = 1`)
	]
);

/**
 * Who works on a post or a task, and what matters most, the oldest first: src/lib/server/work.ts reads
 * who holds what from it. One that was taken back stays, for the activity log.
 */
export const work = pgTable(
	'work',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** A post, or else a task. */
		postId: integer('post_id').references(() => post.id, { onDelete: 'cascade' }),
		taskId: integer('task_id').references((): AnyPgColumn => task.id, { onDelete: 'cascade' }),
		what: text('what', { enum: WORK }).notNull(),
		/** Who holds it from then on, or does not any more. */
		aboutId: uuid('about_id').references(() => person.id, { onDelete: 'set null' }),
		/** Why it matters: for the team only. */
		why: text('why'),
		/** The post it came with, when that one was merged into this one. */
		cameFrom: integer('came_from').references(() => post.id, { onDelete: 'cascade' }),
		/** The status that came with it, or the column of the task. */
		stepId: integer('step_id').references(() => postStep.id, { onDelete: 'set null' }),
		taskStepId: integer('task_step_id').references((): AnyPgColumn => taskStep.id, {
			onDelete: 'set null'
		}),
		// Who did it. Residents never see it.
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		/** Its issue changed hands there. */
		byGitHub: boolean('by_github').notNull().default(false),
		via: via(),
		/** It was theirs there before the hub could know: that is no news. */
		already: boolean('already').notNull().default(false),
		createdAt,
		undoneAt: timestamp('undone_at', { withTimezone: true })
	},
	(table) => [
		index('work_post_idx').on(table.postId),
		index('work_task_idx').on(table.taskId),
		index('work_about_idx').on(table.aboutId),
		index('work_came_from_idx').on(table.cameFrom),
		index('work_step_idx').on(table.stepId),
		index('work_task_step_idx').on(table.taskStepId),
		index('work_person_idx').on(table.personId),
		check('work_on_one_thing', sql`num_nonnulls(${table.postId}, ${table.taskId}) = 1`),
		check(
			'work_why_only_when_highlighted',
			sql`${table.why} is null or ${table.what} = 'highlighted'`
		)
	]
);

/** A private request to the team: src/lib/server/requests.ts. It goes with the account that wrote it. */
export const request = pgTable(
	'request',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		topic: text('topic', { enum: TOPICS }).notNull(),
		subject: text('subject').notNull(),
		authorId: uuid('author_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		// Who takes care of it in the team, and since when: what was said before is not news for them.
		holderId: uuid('holder_id').references(() => person.id, { onDelete: 'set null' }),
		takenAt: timestamp('taken_at', { withTimezone: true }),
		closedAt: timestamp('closed_at', { withTimezone: true }),
		/** Whoever wrote it said that it is solved. If not, the team closed it. */
		solved: boolean('solved').notNull().default(false),
		createdAt
	},
	(table) => [
		index('request_author_idx').on(table.authorId),
		index('request_holder_idx').on(table.holderId),
		index('request_closed_idx').on(table.closedAt)
	]
);

/** What was said in a request, the oldest first. */
export const message = pgTable(
	'message',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		requestId: integer('request_id')
			.notNull()
			.references(() => request.id, { onDelete: 'cascade' }),
		// Empty once the account of someone of the team is deleted: what they answered stays.
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		/** For the team, whatever the role of its author becomes. */
		fromTeam: boolean('from_team').notNull(),
		/** Between people of the team: whoever wrote the request never gets it. */
		note: boolean('note').notNull().default(false),
		body: text('body').notNull(),
		createdAt
	},
	(table) => [
		index('message_request_idx').on(table.requestId, table.createdAt),
		index('message_author_idx').on(table.authorId),
		check('message_note_is_from_team', sql`${table.fromTeam} or not ${table.note}`)
	]
);

/** When someone last read a request that had news for them. */
export const requestRead = pgTable(
	'request_read',
	{
		requestId: integer('request_id')
			.notNull()
			.references(() => request.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		at: timestamp('at', { withTimezone: true }).notNull()
	},
	(table) => [
		primaryKey({ columns: [table.requestId, table.personId] }),
		index('request_read_person_idx').on(table.personId)
	]
);

/** An answer the team often gives: src/lib/server/saved-replies.ts. */
export const savedReply = pgTable('saved_reply', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	name: text('name').notNull(),
	text: text('text').notNull(),
	createdAt
});

/**
 * What someone of the team wrote on its own wall: src/lib/server/feed.ts. Only the team ever gets it,
 * and what is about it.
 */
export const feedPost = pgTable(
	'feed_post',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		// Empty once the account is deleted: what they wrote stays.
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		body: text('body').notNull(),
		/** The problem or the idea of the hub that it is about. */
		postId: integer('post_id').references(() => post.id, { onDelete: 'set null' }),
		/** It is on top of the wall. One at a time. */
		pinnedAt: timestamp('pinned_at', { withTimezone: true }),
		createdAt,
		editedAt: timestamp('edited_at', { withTimezone: true }),
		// Whoever removed it can put it back for an hour. Then the row goes.
		removedAt: timestamp('removed_at', { withTimezone: true }),
		removedBy: uuid('removed_by').references(() => person.id, { onDelete: 'set null' })
	},
	(table) => [
		index('feed_post_created_idx').on(table.createdAt),
		index('feed_post_author_idx').on(table.authorId),
		index('feed_post_post_idx').on(table.postId)
	]
);

export const feedComment = pgTable(
	'feed_comment',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		feedPostId: integer('feed_post_id')
			.notNull()
			.references(() => feedPost.id, { onDelete: 'cascade' }),
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		body: text('body').notNull(),
		createdAt,
		editedAt: timestamp('edited_at', { withTimezone: true }),
		removedAt: timestamp('removed_at', { withTimezone: true }),
		removedBy: uuid('removed_by').references(() => person.id, { onDelete: 'set null' })
	},
	(table) => [
		index('feed_comment_post_idx').on(table.feedPostId, table.createdAt),
		index('feed_comment_author_idx').on(table.authorId)
	]
);

/** "Like": one per person and per post. */
export const feedLike = pgTable(
	'feed_like',
	{
		feedPostId: integer('feed_post_id')
			.notNull()
			.references(() => feedPost.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		createdAt
	},
	(table) => [
		primaryKey({ columns: [table.feedPostId, table.personId] }),
		index('feed_like_person_idx').on(table.personId)
	]
);

/** When someone last read a post of the wall that had news for them. */
export const feedRead = pgTable(
	'feed_read',
	{
		feedPostId: integer('feed_post_id')
			.notNull()
			.references(() => feedPost.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		at: timestamp('at', { withTimezone: true }).notNull()
	},
	(table) => [
		primaryKey({ columns: [table.feedPostId, table.personId] }),
		index('feed_read_person_idx').on(table.personId)
	]
);

/** Something the team has to do, for the team only: src/lib/server/tasks.ts. */
export const task = pgTable(
	'task',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		title: text('title').notNull(),
		body: text('body').notNull().default(''),
		/** Where its newest step put it. */
		column: text('in_column', { enum: COLUMNS }).notNull().default('backlog'),
		/** Empty until someone says how much it matters. */
		priority: text('priority', { enum: PRIORITIES }),
		/** The problem or the idea it is for. */
		postId: integer('post_id').references(() => post.id, { onDelete: 'set null' }),
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		via: via(),
		createdAt,
		/** When its title or its text last changed. */
		editedAt: timestamp('edited_at', { withTimezone: true }),
		// Whoever removed it can put it back for a while. Then only the activity log has its title.
		removedAt: timestamp('removed_at', { withTimezone: true }),
		removedBy: uuid('removed_by').references(() => person.id, { onDelete: 'set null' })
	},
	(table) => [
		index('task_column_idx').on(table.column),
		index('task_post_idx').on(table.postId),
		index('task_author_idx').on(table.authorId),
		index('task_removed_by_idx').on(table.removedBy)
	]
);

/**
 * Two tasks that go together: src/lib/server/related.ts. The lowest number comes first, so it is one
 * row, whichever side it was made from.
 */
export const taskLink = pgTable(
	'task_link',
	{
		oneId: integer('one_id')
			.notNull()
			.references(() => task.id, { onDelete: 'cascade' }),
		otherId: integer('other_id')
			.notNull()
			.references(() => task.id, { onDelete: 'cascade' })
	},
	(table) => [
		primaryKey({ columns: [table.oneId, table.otherId] }),
		index('task_link_other_idx').on(table.otherId),
		check('task_link_has_one_way', sql`${table.oneId} < ${table.otherId}`)
	]
);

/**
 * What was left to do in It's a Plan when the team moved here: src/lib/server/archive.ts. Nobody changes
 * it. Once it is taken out and the hour is over, its words go and its number stays: it never comes back.
 */
export const archivedTask = pgTable(
	'archived_task',
	{
		/** The one it had there. */
		number: integer('number').primaryKey(),
		title: text('title').notNull(),
		body: text('body').notNull(),
		column: text('in_column', { enum: ARCHIVED_COLUMNS }).notNull(),
		priority: text('priority', { enum: PRIORITIES }),
		labels: words('labels'),
		epic: text('epic'),
		links: integer('links')
			.array()
			.notNull()
			.default(sql`'{}'::integer[]`),
		comments: jsonb('comments').$type<ArchivedComment[]>().notNull().default([]),
		writtenAt: timestamp('written_at', { withTimezone: true }).notNull(),
		removedAt: timestamp('removed_at', { withTimezone: true }),
		removedBy: uuid('removed_by').references(() => person.id, { onDelete: 'set null' }),
		via: via()
	},
	(table) => [index('archived_task_removed_by_idx').on(table.removedBy)]
);

/** Where a task went, the oldest first. The first one is made with it. */
export const taskStep = pgTable(
	'task_step',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		taskId: integer('task_id')
			.notNull()
			.references(() => task.id, { onDelete: 'cascade' }),
		column: text('in_column', { enum: COLUMNS }).notNull(),
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		via: via(),
		/** It went along with its issue. */
		byGitHub: boolean('by_github').notNull().default(false),
		createdAt,
		undoneAt: timestamp('undone_at', { withTimezone: true })
	},
	(table) => [
		index('task_step_task_idx').on(table.taskId),
		index('task_step_person_idx').on(table.personId)
	]
);

export const taskLabel = pgTable(
	'task_label',
	{
		taskId: integer('task_id')
			.notNull()
			.references(() => task.id, { onDelete: 'cascade' }),
		labelId: integer('label_id')
			.notNull()
			.references(() => label.id, { onDelete: 'cascade' })
	},
	(table) => [
		primaryKey({ columns: [table.taskId, table.labelId] }),
		index('task_label_label_idx').on(table.labelId)
	]
);

export const taskComment = pgTable(
	'task_comment',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		taskId: integer('task_id')
			.notNull()
			.references(() => task.id, { onDelete: 'cascade' }),
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		via: via(),
		body: text('body').notNull(),
		createdAt,
		editedAt: timestamp('edited_at', { withTimezone: true }),
		// Like a comment of a post: its author can put it back for a while, then the row goes.
		removedAt: timestamp('removed_at', { withTimezone: true })
	},
	(table) => [
		index('task_comment_task_idx').on(table.taskId, table.createdAt),
		index('task_comment_author_idx').on(table.authorId)
	]
);

/** When someone last read a task that had news for them. */
export const taskRead = pgTable(
	'task_read',
	{
		taskId: integer('task_id')
			.notNull()
			.references(() => task.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		at: timestamp('at', { withTimezone: true }).notNull()
	},
	(table) => [
		primaryKey({ columns: [table.taskId, table.personId] }),
		index('task_read_person_idx').on(table.personId)
	]
);

/** A big piece of work that groups tasks, problems and ideas: src/lib/server/epics.ts. */
export const epic = pgTable(
	'epic',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		title: text('title').notNull(),
		/** What it is for, in a sentence or two. */
		goal: text('goal').notNull().default(''),
		ownerId: uuid('owner_id').references(() => person.id, { onDelete: 'set null' }),
		/** The version it should be in: "1.0". */
		release: text('release'),
		highlighted: boolean('highlighted').notNull().default(false),
		/** Why it matters most. */
		why: text('why'),
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		createdAt,
		editedAt: timestamp('edited_at', { withTimezone: true }),
		closedAt: timestamp('closed_at', { withTimezone: true }),
		closedBy: uuid('closed_by').references(() => person.id, { onDelete: 'set null' })
	},
	(table) => [
		index('epic_owner_idx').on(table.ownerId),
		index('epic_author_idx').on(table.authorId),
		index('epic_closed_by_idx').on(table.closedBy),
		check('epic_why_only_when_highlighted', sql`${table.why} is null or ${table.highlighted}`)
	]
);

export const epicLabel = pgTable(
	'epic_label',
	{
		epicId: integer('epic_id')
			.notNull()
			.references(() => epic.id, { onDelete: 'cascade' }),
		labelId: integer('label_id')
			.notNull()
			.references(() => label.id, { onDelete: 'cascade' })
	},
	(table) => [
		primaryKey({ columns: [table.epicId, table.labelId] }),
		index('epic_label_label_idx').on(table.labelId)
	]
);

/** A task or a post in an epic: one epic at most for each. */
export const epicItem = pgTable(
	'epic_item',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		epicId: integer('epic_id')
			.notNull()
			.references(() => epic.id, { onDelete: 'cascade' }),
		taskId: integer('task_id').references(() => task.id, { onDelete: 'cascade' }),
		postId: integer('post_id').references(() => post.id, { onDelete: 'cascade' }),
		createdAt,
		/** The epic was closed before it was done. It comes back when the epic is opened again. */
		leftAt: timestamp('left_at', { withTimezone: true })
	},
	(table) => [
		index('epic_item_epic_idx').on(table.epicId),
		uniqueIndex('epic_item_task_idx')
			.on(table.taskId)
			.where(sql`${table.leftAt} is null`),
		uniqueIndex('epic_item_post_idx')
			.on(table.postId)
			.where(sql`${table.leftAt} is null`),
		check('epic_item_is_one_thing', sql`num_nonnulls(${table.taskId}, ${table.postId}) = 1`)
	]
);

/**
 * An event of the team calendar: src/lib/server/calendar.ts. One that comes back is one row, with its
 * rhythm. A day of it that was changed alone is a row of its own.
 */
export const calendarEvent = pgTable(
	'calendar_event',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		kind: text('kind', { enum: EVENT_KINDS }).notNull(),
		title: text('title'),
		text: text('text'),
		// Its first day and its hour, as a clock says them where it was made up.
		day: date('day').notNull(),
		time: text('time'),
		zone: text('zone').notNull(),
		/** How long it lasts: in minutes with an hour, in days without one. */
		minutes: integer('minutes'),
		days: integer('days').notNull().default(1),
		repeat: jsonb('repeat').$type<Repeat>(),
		/** The days it does not come: taken away, or with a row of their own. */
		skipped: words('skipped'),
		/** The event this one is a day of, and which day it was there. */
		partOf: integer('part_of').references((): AnyPgColumn => calendarEvent.id, {
			onDelete: 'cascade'
		}),
		insteadOf: date('instead_of'),
		// Who made it, or who is away.
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		createdAt,
		/** For Undo. The row goes a little later. */
		removedAt: timestamp('removed_at', { withTimezone: true })
	},
	(table) => [
		index('calendar_event_day_idx').on(table.day),
		index('calendar_event_part_of_idx').on(table.partOf),
		index('calendar_event_person_idx').on(table.personId)
	]
);

/** The private address of the calendar for someone's own app. Only its fingerprint is kept. */
export const calendarLink = pgTable('calendar_link', {
	personId: uuid('person_id')
		.primaryKey()
		.references(() => person.id, { onDelete: 'cascade' }),
	fingerprint: text('fingerprint').notNull().unique(),
	/** The language the events are said in. */
	locale: text('locale', { enum: LOCALES }).notNull(),
	createdAt
});

/**
 * Crashes of the viewer that look the same: src/lib/server/crashes. Only who has the right to see them
 * gets any of these tables.
 */
export const crash = pgTable(
	'crash',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** What makes two crashes the same one: src/lib/server/crashes/signature.ts. */
		signature: text('signature').notNull().unique(),
		kind: text('kind', { enum: CRASH_KINDS }).notNull(),
		place: text('place'),
		keys: words('keys'),
		/** False when its reports say too little to be sure that it is one crash. */
		whole: boolean('whole').notNull().default(true),
		firstAt: timestamp('first_at', { withTimezone: true }).notNull(),
		lastAt: timestamp('last_at', { withTimezone: true }).notNull(),
		/** What the AI calls it, and what it looks like: src/lib/server/ai/crash.ts. */
		aiTitle: text('ai_title'),
		aiSays: text('ai_says'),
		/** How many times the hub asked, and when it last did. */
		tries: integer('tries').notNull().default(0),
		triedAt: timestamp('tried_at', { withTimezone: true })
	},
	(table) => [index('crash_first_idx').on(table.firstAt)]
);

/** One report, kept for a while: a founder chooses how long. It says nothing of who sent it. */
export const crashReport = pgTable(
	'crash_report',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		crashId: integer('crash_id')
			.notNull()
			.references(() => crash.id, { onDelete: 'cascade' }),
		/** Made from its text, so that a report that is sent twice counts once. */
		digest: text('digest').notNull().unique(),
		version: text('version').notNull(),
		system: text('system').notNull(),
		card: text('card').notNull(),
		/** The vendor and the generation of the card. */
		family: text('family').notNull(),
		driver: text('driver'),
		/** The settings that were on. */
		settings: words('settings'),
		/** All that was read of it. */
		text: text('text').notNull(),
		createdAt
	},
	(table) => [
		index('crash_report_crash_idx').on(table.crashId, table.createdAt),
		index('crash_report_created_idx').on(table.createdAt)
	]
);

/** How many reports came from a version, a vendor of graphics cards or a system. They stay for good. */
export const crashCount = pgTable(
	'crash_count',
	{
		crashId: integer('crash_id')
			.notNull()
			.references(() => crash.id, { onDelete: 'cascade' }),
		what: text('what', { enum: COUNTED }).notNull(),
		name: text('name').notNull(),
		reports: integer('reports').notNull()
	},
	(table) => [primaryKey({ columns: [table.crashId, table.what, table.name] })]
);

/** What someone decided about a group. One that was taken back stays, for the activity log. */
export const crashDecision = pgTable(
	'crash_decision',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		crashId: integer('crash_id')
			.notNull()
			.references(() => crash.id, { onDelete: 'cascade' }),
		what: text('what', { enum: CRASH_DECISIONS }).notNull(),
		/** The problem it is about from then on. Empty when it is about none any more. */
		postId: integer('post_id').references(() => post.id, { onDelete: 'set null' }),
		/** Its title, or the version that has the fix, or the one it came back in. */
		text: text('text'),
		// Empty when the hub said it, or once their account is deleted.
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		via: via(),
		createdAt,
		undoneAt: timestamp('undone_at', { withTimezone: true })
	},
	(table) => [
		index('crash_decision_crash_idx').on(table.crashId),
		index('crash_decision_post_idx').on(table.postId),
		index('crash_decision_person_idx').on(table.personId)
	]
);

/** Something to try in the viewer, step by step, and who is asked to: src/lib/server/tests.ts. */
export const test = pgTable(
	'test',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		title: text('title').notNull(),
		/** The viewer to try it with: "0.9.18", "main of today". */
		build: text('build'),
		/** Where to get it. */
		link: text('link'),
		/** The day it should be done by. */
		due: date('due'),
		taskId: integer('task_id').references(() => task.id, { onDelete: 'set null' }),
		/** The problem or the idea it is about. */
		postId: integer('post_id').references(() => post.id, { onDelete: 'set null' }),
		/** The pull request on GitHub that its steps came from. */
		pull: integer('pull'),
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		createdAt,
		editedAt: timestamp('edited_at', { withTimezone: true }),
		/** When its steps last changed. An answer from before is about the earlier ones. */
		stepsAt: timestamp('steps_at', { withTimezone: true }).notNull().defaultNow(),
		closedAt: timestamp('closed_at', { withTimezone: true }),
		closedBy: uuid('closed_by').references(() => person.id, { onDelete: 'set null' }),
		// Like a task: it can be put back for a while. Then only the activity log has its title.
		removedAt: timestamp('removed_at', { withTimezone: true }),
		removedBy: uuid('removed_by').references(() => person.id, { onDelete: 'set null' })
	},
	(table) => [
		index('test_task_idx').on(table.taskId),
		index('test_post_idx').on(table.postId),
		index('test_author_idx').on(table.authorId),
		index('test_closed_by_idx').on(table.closedBy),
		index('test_removed_by_idx').on(table.removedBy)
	]
);

export const testStep = pgTable(
	'test_step',
	{
		testId: integer('test_id')
			.notNull()
			.references(() => test.id, { onDelete: 'cascade' }),
		/** The first one is 0. */
		place: integer('place').notNull(),
		/** What to do. */
		text: text('text').notNull(),
		/** What should happen then. */
		expect: text('expect').notNull().default('')
	},
	(table) => [primaryKey({ columns: [table.testId, table.place] })]
);

/** Who is asked to try it: someone, or everyone with a role. */
export const testAsk = pgTable(
	'test_ask',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		testId: integer('test_id')
			.notNull()
			.references(() => test.id, { onDelete: 'cascade' }),
		personId: uuid('person_id').references(() => person.id, { onDelete: 'cascade' }),
		role: text('role', { enum: TEST_GROUPS }),
		createdAt
	},
	(table) => [
		uniqueIndex('test_ask_person_idx').on(table.testId, table.personId),
		uniqueIndex('test_ask_role_idx').on(table.testId, table.role),
		index('test_ask_theirs_idx').on(table.personId),
		check('test_ask_is_one_thing', sql`num_nonnulls(${table.personId}, ${table.role}) = 1`)
	]
);

/** What someone says once they tried it. One each: the last one counts. */
export const testAnswer = pgTable(
	'test_answer',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		testId: integer('test_id')
			.notNull()
			.references(() => test.id, { onDelete: 'cascade' }),
		// Empty once the account is deleted: what they found stays.
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		/** What they were in the team then: they may have answered for their group. */
		role: text('role', { enum: ROLES }).notNull(),
		verdict: text('verdict', { enum: VERDICTS }).notNull(),
		body: text('body').notNull().default(''),
		answeredAt: timestamp('answered_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('test_answer_person_idx').on(table.testId, table.personId),
		index('test_answer_theirs_idx').on(table.personId)
	]
);

/** When someone last read a test that had news for them. */
export const testRead = pgTable(
	'test_read',
	{
		testId: integer('test_id')
			.notNull()
			.references(() => test.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		at: timestamp('at', { withTimezone: true }).notNull()
	},
	(table) => [
		primaryKey({ columns: [table.testId, table.personId] }),
		index('test_read_person_idx').on(table.personId)
	]
);

/**
 * A post of the blog of Aurora's site: src/lib/server/blog. Only who writes it gets it before its time
 * has come.
 */
export const blogPost = pgTable(
	'blog_post',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		kind: text('kind', { enum: BLOG_KINDS }).notNull().default('blog'),
		/** Its address on the site: written by someone, or made when it is published. */
		slug: text('slug').unique(),
		ownSlug: boolean('own_slug').notNull().default(false),
		/** Empty for a draft. Nothing has to run when the time of a scheduled one comes. */
		publishedAt: timestamp('published_at', { withTimezone: true }),
		/** It was on the site, and was taken off it: its address does not change any more. */
		wasOut: boolean('was_out').notNull().default(false),
		// Who is shown as its author. Empty for the whole team, and once their account is deleted.
		authorId: uuid('author_id').references(() => person.id, { onDelete: 'set null' }),
		// Who started it.
		madeBy: uuid('made_by').references(() => person.id, { onDelete: 'set null' }),
		tags: words('tags'),
		/** Free to share: CC BY 4.0. */
		free: boolean('free').notNull().default(false),
		coverId: uuid('cover_id').references(() => picture.id, { onDelete: 'set null' }),
		/** What the cover shows, for who cannot see it. */
		coverSays: text('cover_says').notNull().default(''),
		createdAt,
		/** What is above changed. Each text has its own. */
		editedAt: timestamp('edited_at', { withTimezone: true }),
		/** For Undo. The row goes a little later. */
		removedAt: timestamp('removed_at', { withTimezone: true }),
		removedBy: uuid('removed_by').references(() => person.id, { onDelete: 'set null' })
	},
	(table) => [
		index('blog_post_published_idx').on(table.publishedAt),
		index('blog_post_author_idx').on(table.authorId),
		index('blog_post_made_by_idx').on(table.madeBy)
	]
);

/** A post of the blog in one language. */
export const blogText = pgTable(
	'blog_text',
	{
		blogPostId: integer('blog_post_id')
			.notNull()
			.references(() => blogPost.id, { onDelete: 'cascade' }),
		language: text('language', { enum: LOCALES }).notNull(),
		title: text('title').notNull().default(''),
		/** Empty: the site shows the start of the text instead. */
		summary: text('summary').notNull().default(''),
		body: text('body').notNull().default(''),
		/** The title or the text changed. */
		editedAt: timestamp('edited_at', { withTimezone: true }),
		/** For Undo. The row goes a little later. */
		removedAt: timestamp('removed_at', { withTimezone: true })
	},
	(table) => [primaryKey({ columns: [table.blogPostId, table.language] })]
);
