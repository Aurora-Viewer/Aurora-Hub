import { and, eq, or, sql, type SQL } from 'drizzle-orm';
import { MOST_ROWS_IN_BELL, type BellLine, type BellRow, type News } from '../bell.ts';
import type { Status } from '../board.ts';
import type { Holder } from '../roles.ts';
import { isShown } from './board.ts';
import type { Database } from './db/index.ts';
import { comment, decision, follow, lastRead, person, post, postStep, vote } from './db/schema.ts';
import { readFeedNews, type Teammate } from './feed.ts';
import { readRequestNews } from './requests.ts';
import { readPullNews } from './reviews.ts';
import { readTaskNews } from './task-news.ts';
import { readTestNews } from './test-news.ts';
import { highlighted, holding } from './work.ts';

// What the bell says (docs/SPEC.md, section 10). Nothing is written when something happens: the news
// is read from what is there. So whoever takes something back takes its news back, and a post that
// thousands follow costs nothing more.

/** Enough to fill the bell: a post seldom has more than a few. */
const MOST_NEWS = 200;

/**
 * Everything someone is told, one line for each thing. They are told about a post from the day they
 * wrote it, voted for it or followed it, and never about what they did themselves. One that they wrote
 * before the hub is theirs from the day they got it back: brought.ts put a vote and a star there then.
 */
const newsFor = (me: string) => sql`(
	with since as (
		select post_id, min(at) as since from (
			select id, created_at from ${post} where author_id = ${me} and source is null
			union all
			select post_id, created_at from ${vote} where person_id = ${me}
			union all
			select post_id, created_at from ${follow} where person_id = ${me}
		) as reasons(post_id, at)
		group by post_id
	),
	told as (
		select post_id, since from since
		where post_id not in (select post_id from ${follow} where person_id = ${me} and not wanted)
	)
	select step.post_id, step.created_at as at,
		case when step.mark = 'beta' then 'beta'
			when step.status is null then 'update' else 'status' end as what,
		step.status::text as status, step.released_in, step.text, null::text as by
	from ${postStep} as step join told using (post_id)
	where step.created_at > told.since and step.person_id is distinct from ${me}
		and step.mark is distinct from 'approved'
		-- What came with the import was said before the hub.
		and (step.person_id is not null or step.by_github
			or step.post_id not in (select id from ${post} where source is not null))
	union all
	select asked.post_id, asked.created_at, 'question', null, null, null, null
	from ${comment} as asked join told using (post_id)
	where asked.question and asked.removed_at is null
		and asked.created_at > told.since and asked.author_id is distinct from ${me}
		and not exists (
			select 1 from ${comment} as later
			where later.post_id = asked.post_id and later.question and later.removed_at is null
				and later.id > asked.id
		)
		and not exists (
			select 1 from ${comment} as answer
			where answer.answer_to = asked.id and answer.helped_at is not null
				and answer.removed_at is null and answer.hidden_at is null
		)
	union all
	select post_id, helped_at, 'helped', null, null, null, null
	from ${comment}
	where author_id = ${me} and helped_at is not null and answer_to is not null
		and removed_at is null and hidden_at is null
	union all
	select answer.post_id, answer.created_at, 'answer', null, null, null, someone.username
	from ${comment} as asked
	join ${comment} as answer on answer.answer_to = asked.id
	left join ${person} as someone on someone.id = answer.author_id
	where asked.author_id = ${me} and asked.question and asked.removed_at is null
		and answer.author_id is distinct from ${me}
		and answer.removed_at is null and answer.hidden_at is null
	union all
	select made.post_id, made.created_at,
		case made.what when 'publish' then 'published' when 'reject' then 'rejected' else 'hidden' end,
		null, null, null, null
	from ${decision} as made join ${post} as theirs on theirs.id = made.post_id
	where made.what in ('publish', 'reject', 'hide') and made.undone_at is null
		and theirs.author_id = ${me} and made.person_id is distinct from ${me}
		and (
			theirs.source is null
			or made.created_at > (select since from since where post_id = theirs.id)
		)
		and not exists (
			select 1 from ${decision} as later
			where later.post_id = made.post_id and later.what in ('publish', 'reject', 'hide')
				and later.undone_at is null and later.id > made.id
		)
	union all
	select made.other_id, made.created_at, 'merged', null, null, gone.title, null
	from ${decision} as made join ${post} as gone on gone.id = made.post_id
		join since on since.post_id = gone.id
	where made.what = 'merge' and made.undone_at is null and made.person_id is distinct from ${me}
		and made.created_at > since.since
		and not exists (
			select 1 from ${follow}
			where person_id = ${me} and not wanted and post_id in (gone.id, made.other_id)
		)
	union all
	select held.post_id, held.at,
		case when held.came_from is null then 'assigned' else 'merged' end,
		null, null, (select title from ${post} where id = held.came_from), null
	from ${holding} as held
	where held.person_id = ${me} and held.given_by is distinct from ${me} and not held.already
	union all
	select marked.post_id, greatest(marked.at, held.at), 'highlighted', null, null, marked.why, null
	from ${highlighted} as marked join ${holding} as held using (post_id)
	where held.person_id = ${me} and marked.given_by is distinct from ${me}
		and (held.given_by is distinct from ${me} or marked.at > held.at)
) as news`;

const unread = sql<boolean>`news.at > greatest(${lastRead.at}, ${person.allReadAt}, '-infinity')`;

/** The newest first. */
async function findNews(db: Database, me: string, only?: SQL) {
	const at = sql`news.at`.mapWith(lastRead.at);
	const found = await db
		.select({
			id: post.id,
			kind: post.kind,
			title: post.title,
			at,
			what: sql<News['what']>`news.what`,
			status: sql<Status>`news.status`,
			releasedIn: sql<string | null>`news.released_in`,
			text: sql<string | null>`news.text`,
			by: sql<string | null>`news.by`,
			unread
		})
		.from(newsFor(me))
		.innerJoin(post, eq(post.id, sql`news.post_id`))
		.innerJoin(person, eq(person.id, me))
		.leftJoin(lastRead, and(eq(lastRead.postId, post.id), eq(lastRead.personId, me)))
		// One that was merged is told about where it is now. Of one that nobody else sees, its author
		// hears that, and nothing else.
		.where(
			and(
				or(
					isShown,
					and(
						eq(post.hidden, 'rejected'),
						eq(post.authorId, me),
						sql`news.what in ('rejected', 'hidden')`
					)
				),
				only
			)
		)
		.orderBy(sql`news.at desc`)
		.limit(MOST_NEWS);

	return [...Map.groupBy(found, (one) => one.id).values()];
}

/** The posts with news for this person, the newest news first. */
export async function readBell(db: Database, me: string): Promise<BellRow[]> {
	return (await findNews(db, me)).slice(0, MOST_ROWS_IN_BELL).flatMap((all) => {
		const [newest] = all;
		if (!newest) return [];
		const { id, kind, title, unread } = newest;
		// Once read, the newest thing is enough.
		const news = tell(unread ? all.filter((one) => one.unread) : [newest]);
		return { id, kind, title, at: newest.at, unread, news };
	});
}

/** The whole bell: the posts, what is theirs alone, the tasks of the team, its wall, and the tests. */
export async function readWholeBell(db: Database, who: Holder & Teammate): Promise<BellLine[]> {
	const [posts, requests, pulls, tasks, feed, tests] = await Promise.all([
		readBell(db, who.id),
		readRequestNews(db, who),
		readPullNews(db, who.id),
		readTaskNews(db, who),
		readFeedNews(db, who),
		readTestNews(db, who)
	]);
	return [...posts, ...requests, ...pulls, ...tasks, ...feed, ...tests]
		.sort((a, b) => b.at.getTime() - a.at.getTime())
		.slice(0, MOST_ROWS_IN_BELL);
}

/** The same news, for local chat: what came between two moments, and they did not read since. */
export async function readFresh(
	db: Database,
	me: string,
	after: Date,
	until: Date
): Promise<Omit<BellRow, 'at' | 'unread'>[]> {
	const between = sql`news.at > ${after.toISOString()} and news.at <= ${until.toISOString()}`;
	return (await findNews(db, me, and(unread, between))).flatMap((all) => {
		const [newest] = all;
		return newest ? { id: newest.id, kind: newest.kind, title: newest.title, news: tell(all) } : [];
	});
}

interface Happened {
	what: News['what'];
	status: Status;
	releasedIn: string | null;
	text: string | null;
	by: string | null;
}

/** Several things on one line: the most important first, and two are enough. */
function tell(happened: Happened[]): News[] {
	const last = (what: News['what']) => happened.find((one) => one.what === what);
	const [asked, moved, beta, merged, published, helped, updated, answered] = (
		['question', 'status', 'beta', 'merged', 'published', 'helped', 'update', 'answer'] as const
	).map(last);
	const important = last('highlighted');
	const news: (News | false | undefined)[] = [
		last('rejected') && { what: 'rejected' },
		last('hidden') && { what: 'hidden' },
		last('assigned') && { what: 'assigned' },
		important && { what: 'highlighted', why: important.text },
		asked && { what: 'question' },
		moved && {
			what: 'status',
			status: moved.status,
			releasedIn: moved.releasedIn,
			why: moved.text
		},
		// Once it is released, the beta says nothing new.
		beta && moved?.status !== 'released' && { what: 'beta' },
		merged && { what: 'merged', title: merged.text ?? '' },
		published && { what: 'published' },
		helped && { what: 'helped' },
		updated && { what: 'update', text: updated.text ?? '' },
		answered && {
			what: 'answer',
			by: answered.by,
			more: happened.filter((one) => one.what === 'answer').length - 1
		}
	];
	return news.filter((one) => !!one).slice(0, 2);
}

/** They read that post, as it was then. */
export async function markRead(
	db: Database,
	personId: string,
	postId: number,
	at: Date
): Promise<void> {
	if ((await db.$count(post, eq(post.id, postId))) === 0) return;
	await db
		.insert(lastRead)
		.values({ postId, personId, at })
		.onConflictDoUpdate({
			target: [lastRead.postId, lastRead.personId],
			// A page left open since yesterday takes nothing back.
			set: { at: sql`greatest(${lastRead.at}, excluded.at)` }
		});
}

/** "Mark all as read". Gives what it was before, for Undo. */
export async function markAllRead(
	db: Database,
	personId: string,
	at: Date | null
): Promise<Date | null> {
	return db.transaction(async (step) => {
		const me = eq(person.id, personId);
		const [before] = await step
			.select({ allReadAt: person.allReadAt })
			.from(person)
			.where(me)
			.for('update');
		await step.update(person).set({ allReadAt: at }).where(me);
		return before?.allReadAt ?? null;
	});
}
