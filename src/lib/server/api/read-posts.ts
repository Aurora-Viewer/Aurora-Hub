import { and, eq, inArray, ne } from 'drizzle-orm';
import {
	boardOf,
	KINDS,
	LONGEST_BODY,
	LONGEST_SEARCH,
	LONGEST_TITLE,
	SORTS,
	STATUSES
} from '../../board.ts';
import { can, isTeam } from '../../roles.ts';
import { askedOf, isShown, readPost, readRows } from '../board.ts';
import { readComments } from '../comments.ts';
import { readCrashesOf } from '../crashes/groups.ts';
import type { Database } from '../db/index.ts';
import { comment, post } from '../db/schema.ts';
import { readEpicOf } from '../epics.ts';
import { readIssue } from '../github/issues.ts';
import { readLabelNames } from '../labels.ts';
import { whereIsNow } from '../moderation.ts';
import { findSimilar } from '../similar.ts';
import { readSteps } from '../steps.ts';
import { readTasksFor } from '../tasks.ts';
import { readTestsFor } from '../tests.ts';
import { readHolder } from '../work.ts';
import { callCrash } from '../../crashes.ts';
import { en } from '../../i18n/en.ts';
import { Refused } from './refused.ts';
import { crashAt, nameEpic, postAt, showPictures, showPost, showTask, testAt } from './shapes.ts';
import { GO_THROUGH, MOST_AT_ONCE } from './takes.ts';
import { tool, type Desk } from './tool.ts';

// What everyone reads on the hub. What waits for a moderator or was hidden is in none of it: an agent
// does not moderate, even for a moderator.

/** The post with that number, wherever a merge took it. */
export async function findPost(db: Database, id: number) {
	const read = async (one: number) =>
		(
			await db
				.select({ id: post.id, kind: post.kind, status: post.status })
				.from(post)
				.where(and(eq(post.id, one), isShown))
		)[0];
	const found = await read(id);
	if (found) return found;
	const there = await whereIsNow(db, id);
	const merged = there && (await read(there.id));
	if (!merged)
		throw new Refused(404, `There is no problem and no idea with the number ${String(id)}.`);
	return merged;
}

/** What people typed in these posts, by their numbers. */
async function readTexts(db: Database, ids: number[]) {
	if (ids.length === 0) return new Map<number, object>();
	const found = await db
		.select({ id: post.id, body: post.body, steps: post.steps, why: post.why })
		.from(post)
		.where(inArray(post.id, ids));
	return new Map(
		found.map(({ id, body, steps, why }): [number, object] => [
			id,
			{ text: body, howToSeeIt: steps || undefined, whyItHelps: why || undefined }
		])
	);
}

/** What people typed, with the signs of its formatting. */
async function readTyped(db: Database, id: number, comments: number[]) {
	const [[texts], said] = await Promise.all([
		db
			.select({ body: post.body, steps: post.steps, why: post.why })
			.from(post)
			.where(eq(post.id, id)),
		comments.length
			? db
					.select({ id: comment.id, body: comment.body })
					.from(comment)
					.where(inArray(comment.id, comments))
			: []
	]);
	return { texts, said: new Map(said.map((one) => [one.id, one.body])) };
}

async function showWhole({ db, site, agent: { person }, now }: Desk, asked: number, most: number) {
	const { id, kind } = await findPost(db, asked);
	const found = await readPost(db, boardOf(kind), id);
	if (!found) throw new Refused(404, 'It is not there any more.');
	const team = isTeam(person.role);
	const tasks = can(person, 'tasks');
	const [progress, talk, holder, labels, forIt, epic, tests, crashes, issue] = await Promise.all([
		readSteps(db, id),
		readComments(db, id, most, undefined, false, now),
		readHolder(db, id),
		team ? readLabelNames(db, id) : undefined,
		tasks ? readTasksFor(db, id) : undefined,
		tasks ? readEpicOf(db, id) : undefined,
		readTestsFor(db, person, { post: id }),
		can(person, 'crashes') ? readCrashesOf(db, id) : undefined,
		can(person, 'link-github') || tasks ? readIssue(db, id, person, now) : undefined
	]);
	const all = [...(talk.pinned ? [talk.pinned] : []), ...talk.rows];
	const whole = all.flatMap((one) => [one, ...(one.answers ?? [])]);
	const { texts, said } = await readTyped(
		db,
		id,
		whole.map((one) => one.id)
	);
	const showComment = (one: (typeof whole)[number]) => ({
		number: one.id,
		by: one.author,
		from: one.origin ?? undefined,
		agent: one.via ?? undefined,
		team: one.fromTeam,
		at: one.createdAt,
		text: said.get(one.id) ?? '',
		helped: one.helped || undefined,
		pictures: one.pictures.length ? showPictures(site, one.pictures) : undefined
	});
	return {
		number: id,
		kind,
		title: found.title,
		status: found.status,
		releasedIn: found.releasedIn ?? undefined,
		address: postAt(site, found),
		by: found.author,
		from: found.origin ?? undefined,
		writtenAt: found.createdAt,
		votes: found.votes,
		workedOnBy: holder?.username,
		text: texts?.body ?? '',
		howToSeeIt: texts?.steps || undefined,
		whyItHelps: texts?.why || undefined,
		seenIn: found.viewer ?? undefined,
		pictures: showPictures(site, found.pictures),
		progress: progress.map((step) => ({
			at: step.at,
			status: step.status ?? undefined,
			releasedIn: step.releasedIn ?? undefined,
			text: step.text ?? undefined
		})),
		comments: all.map((one) => ({
			...showComment(one),
			// A question of the team has its answers with it. The one that waits for some comes first.
			question: one.answers ? true : undefined,
			answers: one.answers?.map(showComment)
		})),
		olderComments: talk.older,
		labels,
		epic: nameEpic(site, epic),
		tasks: forIt?.map((one) => showTask(site, one, true)),
		tests: tests.length
			? tests.map(({ id, title, passed, failed, closedAt }) => ({
					number: id,
					title,
					passed,
					failed,
					open: !closedAt,
					address: testAt(site, id)
				}))
			: undefined,
		crashes: crashes?.length
			? crashes.map((one) => ({
					number: one.id,
					name: callCrash(en.crashes.kinds, one),
					reports: one.reports,
					address: crashAt(site, one.id)
				}))
			: undefined,
		issue: issue?.address ?? undefined
	};
}

export const readsPosts = [
	tool({
		name: 'search_posts',
		title: 'Search problems and ideas',
		about:
			'Lists the problems residents reported and the ideas they asked for. Every word of "text" has to be in the title or the text, in any form: "teleports" finds "teleport". "14" or "#14" also finds the post with that number on the hub, which is not its number on GitHub. Without "text" or "status", what is not planned is left out. With "after", it gives all of them, part by part, those too.',
		method: 'GET',
		path: '/posts',
		takes: {
			text: { is: 'text', most: LONGEST_SEARCH, about: 'The words to look for.' },
			kind: { is: 'choice', of: KINDS, about: 'Only problems, or only ideas.' },
			status: { is: 'choice', of: STATUSES, about: 'Only those that are there.' },
			sort: {
				is: 'choice',
				of: SORTS.filter((one) => one !== 'fixed'),
				about: 'The most votes first (popular, the usual one), or the newest first (new).'
			},
			rows: { is: 'number', most: MOST_AT_ONCE, about: 'How many, 20 without it.' },
			...GO_THROUGH
		},
		run: async (
			{ db, site },
			{ text = '', kind, status, sort = 'popular', rows = 20, after, texts = false }
		) => {
			const asked = askedOf(text);
			const where = and(
				isShown,
				kind && eq(post.kind, kind),
				status && eq(post.status, status),
				asked ?? (status || after !== undefined ? undefined : ne(post.status, 'declined'))
			);
			const [found, total] = await Promise.all([
				// One more says whether there is another part.
				readRows(db, undefined, where, { sort, rows: rows + 1, text, after }),
				db.$count(post, where)
			]);
			const part = found.slice(0, rows);
			const typed = texts
				? await readTexts(
						db,
						part.map((one) => one.id)
					)
				: undefined;
			return {
				total,
				posts: part.map((one) => ({ ...showPost(site, one), ...typed?.get(one.id) })),
				next: after !== undefined && found.length > rows ? part.at(-1)?.id : undefined
			};
		}
	}),
	tool({
		name: 'read_post',
		title: 'Read a problem or an idea',
		about:
			'One problem or idea with all its text, what the team did with it, and its comments. For the team, also its labels, tasks, tests, crash groups and issue on GitHub. A number that was merged into another post gives that one. What was written before the hub has nobody in "by": "from" says that it comes from the old boards, "fider" or "github", or that the "team" wrote it there. "votes" also counts those it had there.',
		method: 'GET',
		path: '/posts/{post}',
		takes: {
			post: { is: 'number', needed: true, about: 'Its number, the one in its address.' },
			comments: {
				is: 'number',
				most: 200,
				about: 'How many of the newest comments, 50 without it.'
			}
		},
		run: (desk, { post, comments = 50 }) => showWhole(desk, post, comments)
	}),
	tool({
		name: 'find_similar_posts',
		title: 'Find posts that say the same',
		about:
			'The problems and ideas closest to a title and a text, by their words. Look here before you write a new task, or to see whether something is known.',
		method: 'GET',
		path: '/similar-posts',
		takes: {
			title: { is: 'text', most: LONGEST_TITLE, needed: true, about: 'What it is, in one line.' },
			text: { is: 'text', most: LONGEST_BODY, about: 'More words about it.' },
			kind: { is: 'choice', of: KINDS, about: 'What it is, a problem without it.' }
		},
		run: async ({ db, site }, { title, text, kind = 'problem' }) => {
			const found = await findSimilar(db, { kind, title, text: text ?? '' });
			return {
				posts: found.map((one) => ({
					...showPost(site, one),
					close: one.very ? 'very similar' : 'maybe related',
					sharedWords: one.shared
				}))
			};
		}
	})
];
