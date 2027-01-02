import { and, eq, isNotNull, isNull, lte, or, sql, type Column, type SQL } from 'drizzle-orm';
import type { BellRow, FeedNews, News, RequestNews, TaskNews, TestNews } from '../bell.ts';
import { boardOf } from '../board.ts';
import type { PullNews } from '../pulls.ts';
import { loadMessages, type Locale } from '../i18n/index.ts';
import { rightsOf } from '../roles.ts';
import { readFresh } from './bell.ts';
import type { Database } from './db/index.ts';
import {
	comment,
	decision,
	follow,
	message,
	person,
	post,
	postStep,
	pull,
	request,
	reviewRequest,
	task,
	taskComment,
	vote,
	work
} from './db/schema.ts';
import { readFeedNews, toldByFeed } from './feed.ts';
import { readChoices } from './members.ts';
import { readRequestNews } from './requests.ts';
import { readPullNews } from './reviews.ts';
import { ObjectAway, type InWorld } from './sign-in/relay.ts';
import { readTaskNews, toldByNames } from './task-news.ts';
import { readTestNews, toldByTests } from './test-news.ts';

// The news of the bell, said in local chat in Second Life (docs/SPEC.md, section 10). Nothing waits
// in a list: like the bell, it is read from what is there. So nobody is told about what was taken
// back, nor about what they read on the hub meanwhile.

const MINUTE = 60_000;
/** News is this old before it is said: time to take a mistake back, or to read it on the hub. */
const SETTLES = 10 * MINUTE;
/** One message in that time, whatever happens. */
const APART = 60 * MINUTE;
/** What nobody could say for a day, the bell alone tells. */
const LASTS = 24 * 60 * MINUTE;
/** The object stops for two seconds at each message. It has to be free for the codes. */
const PAUSE = 5_000;

/** Second Life cuts a message there, in bytes. The end of ours is how to stop them. */
export const LONGEST_MESSAGE = 1023;
const LONGEST_TITLE = 120;
const LONGEST_NEWS = 200;
const MOST_POSTS = 3;

const bytes = (text: string) => Buffer.byteLength(text);

/** As much as fits, never half a letter. */
function cut(text: string, longest: number): string {
	if (bytes(text) <= longest) return text;
	let kept = '';
	for (const { segment } of new Intl.Segmenter().segment(text)) {
		if (bytes(kept + segment) > longest - bytes('…')) break;
		kept += segment;
	}
	return `${kept.trimEnd()}…`;
}

/**
 * What a person wrote, on one line and without a link. A viewer makes a link of any address it reads
 * in local chat, and our name is in front of this one: nobody else chooses where it leads.
 */
export function harmless(text: string): string {
	return text
		.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
		.replace(/\p{Cf}/gu, '')
		.replace(/:(?=\/)/g, ': ')
		.replace(/([\p{L}\p{N}])\.(?=\p{L}{2})/gu, '$1. ')
		.trim();
}

function harmlessNews(news: News): News {
	switch (news.what) {
		case 'update':
			return { ...news, text: harmless(news.text) };
		case 'merged':
			return { ...news, title: cut(harmless(news.title), LONGEST_TITLE) };
		case 'status':
		case 'highlighted':
			return { ...news, why: news.why && harmless(news.why) };
		default:
			return news;
	}
}

interface Mine {
	requests?: Pick<RequestNews, 'id' | 'what'>[];
	pulls?: Pick<PullNews, 'id' | 'title' | 'what' | 'by'>[];
	tasks?: Pick<TaskNews, 'id' | 'title' | 'news'>[];
	feed?: Pick<FeedNews, 'id' | 'what'>[];
	tests?: Pick<TestNews, 'id' | 'title' | 'what' | 'by'>[];
}

/**
 * The message, in their language. Of a private request and of the wall of the team it says that
 * something is new, and where: not a word of it, not even its subject.
 */
export async function writeNews(
	rows: Pick<BellRow, 'id' | 'kind' | 'title' | 'news'>[],
	locale: Locale,
	site: string,
	/** What is theirs alone. */
	{ requests = [], pulls = [], tasks = [], feed = [], tests = [] }: Mine = {}
): Promise<string> {
	const t = await loadMessages(locale);
	const letters = requests.map(({ id, what }) => {
		const place = what === 'answered' ? 'requests' : 'inbox';
		return `${t.requests.chat[what]}\n${site}/${place}/${String(id)}`;
	});
	const say = (title: string, what: string[], address: string) => {
		const named = t.chat.post(cut(harmless(title), LONGEST_TITLE));
		return `${named} ${cut(what.join(' · '), LONGEST_NEWS)}\n${site}/${address}`;
	};
	const given = tasks.map(({ id, title, news }) => {
		const what = news.map((one) =>
			t.tasks.news(one.what === 'highlighted' ? { ...one, why: one.why && harmless(one.why) } : one)
		);
		return say(title, what, `tasks/${String(id)}`);
	});
	const posts = rows.map(({ id, kind, title, news }) => {
		const what = news.map((one) => t.bell.news(kind, harmlessNews(one)));
		return say(title, what, `${boardOf(kind)}/${String(id)}`);
	});
	const changes = pulls.map(({ id, title, what, by }) => {
		const { said, someone, wasMerged } = t.pulls;
		const named = t.chat.post(cut(harmless(title), LONGEST_TITLE));
		const words = what === 'merged' ? wasMerged : said[what](by ?? someone);
		return `${named} ${words}\n${site}/pull-requests?pr=${String(id)}`;
	});
	const onWall = feed.map(
		({ id, what }) => `${t.feed.chat[what]}\n${site}/feed?post=${String(id)}`
	);
	const tried = tests.map(({ id, title, what, by }) =>
		say(title, [t.tests.news[what](by ?? t.comments.deleted)], `tests/${String(id)}`)
	);
	// What is for them alone comes first.
	const lines = [...letters, ...changes, ...given, ...tried, ...onWall, ...posts];
	// Not every font of a viewer has the narrow spaces of French.
	const all = (count: number) =>
		[
			t.chat.news,
			...lines.slice(0, count),
			...(lines.length > count ? [t.chat.more(lines.length - count)] : []),
			`${t.chat.stop} ${site}/profile/settings`
		]
			.join('\n')
			.replace(/[\u00a0\u202f]/g, ' ');
	let count = Math.min(lines.length, MOST_POSTS);
	while (count > 1 && bytes(all(count)) > LONGEST_MESSAGE) count -= 1;
	return all(count);
}

/** Who may have something to hear: something happened on a post or a task of theirs since they were told. */
async function findConcerned(db: Database, now: number): Promise<string[]> {
	const at = (time: number) => sql`${new Date(time).toISOString()}::timestamptz`;
	const lately = (when: Column | SQL) =>
		sql`${when} > ${at(now - LASTS)} and ${when} <= ${at(now - SETTLES)}`;
	const touched = sql`(select post_id from happened)`;
	const found = await db
		.selectDistinct({ id: person.id })
		.from(
			sql`(
				with happened(post_id, at) as (
					select post_id, created_at from ${postStep} where ${lately(postStep.createdAt)}
					union all
					select post_id, created_at from ${comment}
					where (question or answer_to is not null) and ${lately(comment.createdAt)}
					union all
					select post_id, helped_at from ${comment} where ${lately(comment.helpedAt)}
					union all
					select post_id, created_at from ${decision} where ${lately(decision.createdAt)}
					union all
					select other_id, created_at from ${decision}
					where other_id is not null and ${lately(decision.createdAt)}
					union all
					select post_id, created_at from ${work} where ${lately(work.createdAt)}
				),
				concerned(post_id, person_id) as (
					select id, author_id from ${post} where id in ${touched}
					union all
					select post_id, person_id from ${vote} where post_id in ${touched}
					union all
					select post_id, person_id from ${follow} where wanted and post_id in ${touched}
					union all
					select post_id, author_id from ${comment}
					where (question or answer_to is not null) and post_id in ${touched}
					union all
					select post_id, about_id from ${work} where post_id in ${touched}
				)
				select at, person_id from happened join concerned using (post_id)
				union all
				select said.created_at,
					case when said.from_team then asked.author_id else asked.holder_id end
				from ${message} as said join ${request} as asked on asked.id = said.request_id
				where not said.note and ${lately(sql`said.created_at`)}
				union all
				select ${reviewRequest.answeredAt}, ${pull.personId}
				from ${reviewRequest} join ${pull} using (project, number)
				where ${lately(reviewRequest.answeredAt)}
				union all
				select ${pull.reviewedAt}, ${pull.personId} from ${pull} where ${lately(pull.reviewedAt)}
				union all
				select ${pull.endedAt}, ${pull.personId}
				from ${pull} where state = 'merged' and ${lately(pull.endedAt)}
				union all
				${toldByFeed(lately)}
				union all
				${toldByNames(lately)}
				union all
				${toldByTests(lately)}
				union all
				select touched.created_at, theirs.person_id
				from (
					select task_id, created_at from ${work}
					where task_id is not null and ${lately(work.createdAt)}
					union all
					select task_id, created_at from ${taskComment} where ${lately(taskComment.createdAt)}
				) as touched
				join (
					select id as task_id, author_id as person_id from ${task}
					union all
					select task_id, about_id from ${work} where task_id is not null
				) as theirs using (task_id)
			) as lately`
		)
		.innerJoin(person, eq(person.id, sql`lately.person_id`))
		.where(
			and(
				person.chatNews,
				isNotNull(person.avatarKey),
				sql`lately.at > ${person.toldUntil}`,
				or(isNull(person.toldAt), lte(person.toldAt, new Date(now - APART)))
			)
		)
		.limit(50);
	return found.map(({ id }) => id);
}

interface Telling {
	/** The address of the hub. */
	site: string;
	now?: () => number;
	pause?: () => Promise<unknown>;
}

/** Says what there is to say, one person after the other. Gives how many heard something. */
export async function tellNews(
	db: Database,
	world: Pick<InWorld, 'tellLater'>,
	{
		site,
		now = Date.now,
		pause = () => new Promise((go) => setTimeout(go, PAUSE).unref())
	}: Telling
): Promise<number> {
	let told = 0;
	for (;;) {
		const people = await findConcerned(db, now());
		if (people.length === 0) return told;
		for (const id of people) {
			// They may have turned it off, read it or left since the list was made.
			const me = and(eq(person.id, id), person.chatNews, isNotNull(person.avatarKey));
			const [who] = await db
				.select({
					key: person.avatarKey,
					locale: person.locale,
					toldUntil: person.toldUntil,
					username: person.username,
					role: person.role
				})
				.from(person)
				.where(me);
			if (!who?.key) continue;
			const until = new Date(now() - SETTLES);
			const after = new Date(Math.max(who.toldUntil.getTime(), now() - LASTS));
			const rights = rightsOf(who.role, await readChoices(db));
			const rows = await readFresh(db, id, after, until);
			const requests = await readRequestNews(db, { id, rights }, { after, until });
			const pulls = await readPullNews(db, id, { after, until });
			const { username, role } = who;
			const tasks = await readTaskNews(db, { id, username, rights }, { after, until });
			const feed = await readFeedNews(db, { id, username, role }, { after, until });
			const tests = await readTestNews(db, { id, role, rights }, { after, until });
			const mine = { requests, pulls, tasks, feed, tests };
			const some = [rows, ...Object.values(mine)].some((news) => news.length > 0);
			if (some) {
				const news = await writeNews(rows, who.locale ?? 'en', site, mine);
				await world.tellLater(who.key, news);
			}
			// Written once the object has it: when it is away, the next round tries again.
			await db
				.update(person)
				.set({ toldUntil: until, ...(some && { toldAt: new Date(now()) }) })
				.where(me);
			if (some) {
				told += 1;
				await pause();
			}
		}
	}
}

/** Turned on again, it does not say what they missed: the bell has it. */
export async function setChatNews(db: Database, me: string, wanted: boolean): Promise<void> {
	await db
		.update(person)
		.set({ chatNews: wanted, ...(wanted && { toldUntil: new Date() }) })
		.where(eq(person.id, me));
}

// Like the database: "npm run dev" starts the hub again after each change to it.
const kept = globalThis as typeof globalThis & { auroraHubChatNews?: true };

/** Says the news all day long, until the hub stops. */
export function startChatNews(db: Database, world: InWorld, site: string): void {
	if (kept.auroraHubChatNews) return;
	kept.auroraHubChatNews = true;
	let timer: NodeJS.Timeout;
	let stopped = false;
	const next = () => (timer = setTimeout(() => void round(), MINUTE).unref());
	const round = async () => {
		try {
			await tellNews(db, world, { site });
		} catch (problem) {
			// No object: the sign-in page says it, and its owner hears it in Second Life.
			if (!stopped && !(problem instanceof ObjectAway))
				console.error('The news in local chat:', problem);
		}
		if (!stopped) next();
	};
	process.once('SIGTERM', () => {
		stopped = true;
		clearTimeout(timer);
	});
	next();
}
