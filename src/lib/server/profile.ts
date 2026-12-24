import {
	and,
	asc,
	eq,
	inArray,
	isNotNull,
	isNull,
	notInArray,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import { boardOf, type Kind, type PostRow } from '../board.ts';
import { collectTokens } from './api/tokens.ts';
import { collectBlocks, forgetBlocks } from './blocks.ts';
import { isFollowed, isShown, readRows } from './board.ts';
import { collectBlog, forgetInBlog } from './blog/posts.ts';
import { collectEvents } from './calendar.ts';
import { eraseComments } from './comments.ts';
import type { Database } from './db/index.ts';
import {
	calendarEvent,
	change,
	comment,
	decision,
	feedRead,
	follow,
	knownBrowser,
	githubAccount,
	lastRead,
	person,
	picture,
	post,
	report,
	requestRead,
	session,
	task,
	taskComment,
	taskRead,
	testRead,
	vote,
	work
} from './db/schema.ts';
import { collectFeed, forgetInFeed } from './feed.ts';
import { collectRequests } from './requests.ts';
import { collectPulls } from './reviews.ts';
import { collectTests } from './tests.ts';

// What someone finds on their profile (docs/SPEC.md, section 3).

export interface Mine {
	posts: number;
	followed: number;
	/** Their first day on the hub. */
	since: Date;
}

const isTheirs = (me: string) => eq(post.authorId, me);

/** What their profile says of them, on each of its pages. */
export async function readMine(db: Database, me: string): Promise<Mine> {
	const [[found], posts, followed] = await Promise.all([
		db.select({ since: person.createdAt }).from(person).where(eq(person.id, me)),
		db.$count(post, isTheirs(me)),
		db.$count(post, isFollowed(me))
	]);
	return { posts, followed, since: found?.since ?? new Date() };
}

interface Listed<Row> {
	posts: Row[];
	/** The list goes on. */
	more: boolean;
}

/** Their own posts, the newest first. Those that wait, were refused or were merged are here too. */
export async function readTheirPosts(
	db: Database,
	me: string,
	rows: number
): Promise<Listed<PostRow>> {
	const found = await readRows(db, me, isTheirs(me), { sort: 'new', rows: rows + 1 });
	return { posts: found.slice(0, rows), more: found.length > rows };
}

export type FollowedRow = PostRow & { followed: boolean };

/**
 * The posts they are told about, the last that changed first. One of `kept` stays in its place when
 * its star was just put out, for them to press it again.
 */
export async function readFollowed(
	db: Database,
	me: string,
	rows: number,
	kept: number[] = []
): Promise<Listed<FollowedRow>> {
	const listed = kept.length > 0 ? or(isFollowed(me), inArray(post.id, kept)) : isFollowed(me);
	const found = await readRows(db, me, and(isShown, listed), { sort: 'changed', rows: rows + 1 });
	const posts = found.slice(0, rows);
	const stillFollowed =
		kept.length > 0
			? await db
					.select({ id: post.id })
					.from(post)
					.where(and(inArray(post.id, kept), isFollowed(me)))
			: [];
	return {
		posts: posts.map((row) => ({
			...row,
			followed: !kept.includes(row.id) || stillFollowed.some((one) => one.id === row.id)
		})),
		more: found.length > rows
	};
}

export async function setShowAdult(db: Database, me: string, wanted: boolean): Promise<void> {
	await db.update(person).set({ showAdult: wanted }).where(eq(person.id, me));
}

/**
 * Deletes an account. What everyone reads stays, without a name; what nobody else saw goes too. False
 * for the only founder: nobody could name another one.
 */
export async function deleteAccount(db: Database, me: string, now = new Date()): Promise<boolean> {
	return db.transaction(async (step) => {
		// Someone made up for the test site has no avatar, and cannot sign in. Locked, so that two
		// founders who leave together do not both see the other one.
		const founders = await step
			.select({ id: person.id })
			.from(person)
			.where(and(eq(person.role, 'founder'), isNotNull(person.avatarKey)))
			.orderBy(asc(person.id))
			.for('update');
		if (founders.length === 1 && founders[0]?.id === me) return false;
		// One that the team hid later is not only theirs: others voted for it and wrote under it.
		const hidLater = step
			.select({ id: decision.postId })
			.from(decision)
			.where(eq(decision.what, 'hide'));
		await step
			.delete(post)
			.where(
				and(isTheirs(me), inArray(post.hidden, ['held', 'rejected']), notInArray(post.id, hidLater))
			);
		await eraseComments(
			step,
			and(eq(comment.authorId, me), or(isNotNull(comment.removedAt), isNotNull(comment.hiddenAt))),
			now
		);
		await forgetInFeed(step, me);
		await forgetBlocks(step, me, now);
		await forgetInBlog(step, me);
		await step
			.delete(taskComment)
			.where(and(eq(taskComment.authorId, me), isNotNull(taskComment.removedAt)));
		// Their other events stay: the team still meets.
		await step
			.delete(calendarEvent)
			.where(and(eq(calendarEvent.personId, me), eq(calendarEvent.kind, 'away')));
		// The tables say what goes with it: the sessions, the photo, the votes, the stars,
		// the private requests, the GitHub account, the likes on the wall of the team.
		await step.delete(person).where(eq(person.id, me));
		return true;
	});
}

/**
 * What else they read, and when. By number only: a request can be someone else's, who wrote to the
 * team.
 */
async function readElsewhere(db: Database, me: string) {
	const requests = db
		.select({ number: requestRead.requestId, readOn: requestRead.at })
		.from(requestRead)
		.where(eq(requestRead.personId, me));
	const tasks = db
		.select({ number: taskRead.taskId, readOn: taskRead.at })
		.from(taskRead)
		.where(eq(taskRead.personId, me));
	const tests = db
		.select({ number: testRead.testId, readOn: testRead.at })
		.from(testRead)
		.where(eq(testRead.personId, me));
	const feed = db
		.select({ number: feedRead.feedPostId, readOn: feedRead.at })
		.from(feedRead)
		.where(eq(feedRead.personId, me));
	const all = await Promise.all([requests, tasks, tests, feed]);
	const names = ['a private request', 'a task', 'a test', 'a post on the wall of the team'];
	return all
		.flatMap((rows, turn) => rows.map((row) => ({ what: names[turn], ...row })))
		.sort((a, b) => a.readOn.getTime() - b.readOn.getTime());
}

/** Everything the hub has about someone, for them to keep: one file, in plain words. */
export async function collectData(db: Database, me: string, site: string) {
	const address = (id: number, kind: Kind) => `${site}/${boardOf(kind)}/${String(id)}`;
	const readPictures = (where: SQL | undefined) =>
		db
			.select({ postId: picture.postId, commentId: picture.commentId, id: picture.id })
			.from(picture)
			.leftJoin(post, eq(post.id, picture.postId))
			.leftJoin(comment, eq(comment.id, picture.commentId))
			.where(where)
			.orderBy(asc(picture.place));
	const about = { id: post.id, kind: post.kind, title: post.title };
	const aboutTask = { id: task.id, title: task.title };

	const [
		[who],
		changes,
		sessions,
		posts,
		comments,
		votes,
		follows,
		read,
		readToo,
		given,
		ofPosts,
		ofComments,
		requests,
		[onGitHub],
		pulls,
		teamFeed,
		tasks,
		saidOfTasks,
		givenTasks,
		calendar,
		tests,
		agents,
		blogPosts,
		browsers,
		reports,
		blocks
	] = await Promise.all([
		db.select().from(person).where(eq(person.id, me)),
		db.select().from(change).where(eq(change.aboutId, me)).orderBy(asc(change.id)),
		db.select().from(session).where(eq(session.personId, me)).orderBy(asc(session.createdAt)),
		db.select().from(post).where(isTheirs(me)).orderBy(asc(post.id)),
		db
			.select({ about, comment })
			.from(comment)
			.innerJoin(post, eq(post.id, comment.postId))
			.where(and(eq(comment.authorId, me), isNull(comment.removedAt)))
			.orderBy(asc(comment.id)),
		db
			.select({ about, on: vote.createdAt })
			.from(vote)
			.innerJoin(post, eq(post.id, vote.postId))
			.where(eq(vote.personId, me))
			.orderBy(asc(vote.createdAt)),
		db
			.select({ about, on: follow.createdAt, follows: follow.wanted })
			.from(follow)
			.innerJoin(post, eq(post.id, follow.postId))
			.where(eq(follow.personId, me))
			.orderBy(asc(follow.createdAt)),
		db
			.select({ about, on: lastRead.at })
			.from(lastRead)
			.innerJoin(post, eq(post.id, lastRead.postId))
			.where(eq(lastRead.personId, me))
			.orderBy(asc(lastRead.at)),
		readElsewhere(db, me),
		db
			.select({ about, on: work.createdAt, what: work.what })
			.from(work)
			.innerJoin(post, eq(post.id, work.postId))
			.where(and(eq(work.aboutId, me), isNull(work.undoneAt), isNull(work.cameFrom)))
			.orderBy(asc(work.id)),
		readPictures(isTheirs(me)),
		readPictures(eq(comment.authorId, me)),
		collectRequests(db, me, site),
		db.select().from(githubAccount).where(eq(githubAccount.personId, me)),
		collectPulls(db, me),
		collectFeed(db, me, site),
		db
			.select()
			.from(task)
			.where(and(eq(task.authorId, me), isNull(task.removedAt)))
			.orderBy(asc(task.id)),
		db
			.select({ about: aboutTask, comment: taskComment })
			.from(taskComment)
			.innerJoin(task, eq(task.id, taskComment.taskId))
			.where(
				and(eq(taskComment.authorId, me), isNull(taskComment.removedAt), isNull(task.removedAt))
			)
			.orderBy(asc(taskComment.id)),
		db
			.select({ about: aboutTask, on: work.createdAt, what: work.what })
			.from(work)
			.innerJoin(task, eq(task.id, work.taskId))
			.where(and(eq(work.aboutId, me), isNull(work.undoneAt), isNull(task.removedAt)))
			.orderBy(asc(work.id)),
		collectEvents(db, me),
		collectTests(db, me, site),
		collectTokens(db, me),
		collectBlog(db, me, site),
		db
			.select({ lastSignedInOn: knownBrowser.lastUsedAt })
			.from(knownBrowser)
			.where(eq(knownBrowser.personId, me))
			.orderBy(asc(knownBrowser.lastUsedAt)),
		db
			.select({ about, report })
			.from(report)
			.leftJoin(comment, eq(comment.id, report.commentId))
			.innerJoin(post, eq(post.id, sql`coalesce(${report.postId}, ${comment.postId})`))
			.where(eq(report.personId, me))
			.orderBy(asc(report.id)),
		collectBlocks(db, me)
	]);
	if (!who) return undefined;

	const files = (found: typeof ofPosts) => found.map(({ id }) => `${site}/pictures/${id}/large`);
	const named = ({ id, kind, title }: Pick<PostRow, 'id' | 'kind' | 'title'>) => ({
		title,
		address: address(id, kind)
	});
	const namedTask = ({ id, title }: { id: number; title: string }) => ({
		title,
		address: `${site}/tasks/${String(id)}`
	});
	return {
		account: {
			username: who.username,
			role: who.role,
			onTheHubSince: who.createdAt,
			secondLifeAccountMadeOn: who.born,
			paymentInfoOnFile: who.paymentInfo,
			photo: who.photoId && `${site}/photos/${who.photoId}`,
			photosRemovedByTheTeamOn: changes
				.filter(({ what }) => what === 'photo')
				.map(({ createdAt }) => createdAt),
			rolesGiven: changes
				.filter(({ what }) => what === 'role')
				.map(({ before, after, createdAt }) => ({ before, after, on: createdAt })),
			gitHubAccount: onGitHub ? { name: onGitHub.login, linkedOn: onGitHub.createdAt } : null
		},
		settings: {
			showAdultContent: who.showAdult,
			messagesInSecondLife: who.chatNews,
			language: who.locale
		},
		signedIn: sessions.map(({ device, browser, system, country, createdAt, lastSeenAt }) => ({
			device,
			browser,
			system,
			country,
			since: createdAt,
			lastUsed: lastSeenAt
		})),
		knownBrowsers: browsers,
		agents,
		posts: posts.map(
			({ id, kind, title, body, steps, viewer, why, status, hidden, source, ...post }) => ({
				kind,
				title,
				address: address(id, kind),
				writtenOn: post.createdAt,
				// They wrote it there before the hub, and got it back.
				cameFrom: source,
				changedOn: post.editedAt,
				status: hidden ?? status,
				body,
				steps,
				viewer,
				why,
				pictures: files(ofPosts.filter((one) => one.postId === id))
			})
		),
		comments: comments.map(({ about, comment: { id, body, source, ...said } }) => ({
			on: named(about),
			writtenOn: said.createdAt,
			cameFrom: source,
			changedOn: said.editedAt,
			hiddenByTheTeamOn: said.hiddenAt,
			body,
			pictures: files(ofComments.filter((one) => one.commentId === id))
		})),
		votes: votes.map(({ about, on }) => ({ ...named(about), votedOn: on })),
		follows: follows.map(({ about, on, follows }) => ({ ...named(about), follows, chosenOn: on })),
		newsRead: {
			allOfItOn: who.allReadAt,
			posts: read.map(({ about, on }) => ({ ...named(about), readOn: on })),
			elsewhere: readToo
		},
		work: [
			...given.map(({ about, on, what }) => ({ ...named(about), what, on })),
			...givenTasks.map(({ about, on, what }) => ({ ...namedTask(about), what, on }))
		].sort((a, b) => a.on.getTime() - b.on.getTime()),
		// For the team only, and theirs all the same.
		tasks: tasks.map(({ id, title, body, createdAt }) => ({
			...namedTask({ id, title }),
			writtenOn: createdAt,
			body
		})),
		commentsOnTasks: saidOfTasks.map(({ about, comment: { body, createdAt, editedAt } }) => ({
			on: namedTask(about),
			writtenOn: createdAt,
			changedOn: editedAt,
			body
		})),
		reports: reports.map(({ about, report: { commentId, fault, words, createdAt } }) => ({
			on: named(about),
			what: commentId ? 'a comment' : 'the post',
			fault,
			words,
			reportedOn: createdAt
		})),
		blocked: blocks,
		requests,
		calendar,
		...pulls,
		...tests,
		...(teamFeed && { teamFeed }),
		...(blogPosts && { blogPosts })
	};
}
