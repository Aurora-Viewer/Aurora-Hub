import { and, eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { News } from '../bell.ts';
import type { Status } from '../board.ts';
import { rightsOf } from '../roles.ts';
import { markAllRead, markRead } from './bell.ts';
import { setFollow, setVote } from './board.ts';
import { harmless, LONGEST_MESSAGE, setChatNews, tellNews, writeNews } from './chat-news.ts';
import type { Database } from './db/index.ts';
import { githubAccount, person, post, pull, reviewRequest, setting } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { addFeedComment, addFeedPost } from './feed.ts';
import { giveTo, highlight } from './giving.ts';
import { markRequestRead, openRequest, say, takeRequest } from './requests.ts';
import { ObjectAway } from './sign-in/relay.ts';
import { moveTo, takeBack } from './steps.ts';
import { addTask, addTaskComment } from './tasks.ts';
import { addTest, answerTest, readTest } from './tests.ts';

const SITE = 'https://hub.example';

let db: Database;
let turn = 0;
let nova: { id: string; key: string };
let team: { id: string; key: string };
let id: number;
/** What was said, by whom it was heard. */
let heard: { key: string; text: string }[];

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

async function newPerson(name: string) {
	const key = `a0000000-0000-4000-8000-${String(++turn).padStart(12, '0')}`;
	const username = `${name}${String(turn)}.test`;
	const [one] = await db
		.insert(person)
		.values({ username, avatarKey: key, role: 'founder' })
		.returning({ id: person.id });
	return { id: one?.id ?? '', key, username };
}

async function newPost(title: string, author = nova.id) {
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title, body: 'x', authorId: author })
		.returning({ id: post.id });
	return made?.id ?? 0;
}

beforeEach(async () => {
	heard = [];
	// Those of the other tests hear nothing here.
	await db.update(person).set({ chatNews: false });
	nova = await newPerson('nova');
	team = await newPerson('team');
	id = await newPost('Slow doors');
});

const moment = () => new Promise((done) => setTimeout(done, 2));
const move = async (from: Status, to: Status, about = id) => {
	await moment();
	const by = { id: team.id, rights: rightsOf('founder') };
	const done = await moveTo(db, 'problems', about, by, { from, to });
	return 'step' in done ? done.step : 0;
};

/** All that is there gets older. */
async function wait(minutes: number) {
	const times = {
		post: ['created_at'],
		post_step: ['created_at'],
		vote: ['created_at'],
		follow: ['created_at'],
		last_read: ['at'],
		work: ['created_at'],
		request: ['created_at', 'taken_at'],
		message: ['created_at'],
		request_read: ['at'],
		pull: ['reviewed_at', 'ended_at'],
		review_request: ['answered_at'],
		github_account: ['read_at'],
		feed_post: ['created_at'],
		feed_comment: ['created_at'],
		feed_read: ['at'],
		task: ['created_at'],
		task_comment: ['created_at'],
		test: ['created_at', 'steps_at'],
		test_ask: ['created_at'],
		test_answer: ['answered_at'],
		person: ['all_read_at', 'told_until', 'told_at']
	};
	for (const [table, columns] of Object.entries(times)) {
		const older = columns.map((one) => `${one} = ${one} - interval '${String(minutes)} minutes'`);
		await db.execute(sql.raw(`update ${table} set ${older.join(', ')}`));
	}
}

/** The hub says its news after this long. */
async function tell(minutes: number, away = false) {
	await wait(minutes);
	const tellLater = (key: string, text: string) => {
		if (away) return Promise.reject(new ObjectAway());
		heard.push({ key, text });
		return Promise.resolve();
	};
	return tellNews(db, { tellLater }, { site: SITE, pause: () => Promise.resolve() });
}
const texts = (who = nova) => heard.filter(({ key }) => key === who.key).map(({ text }) => text);

describe('the news in local chat', () => {
	it('says what changed, where to read it and how to stop it', async () => {
		await move('new', 'planned');
		expect(await tell(11)).toBe(1);
		expect(texts()).toEqual([
			[
				'News from the hub',
				'“Slow doors”: The team will fix this',
				`${SITE}/problems/${String(id)}`,
				`To stop these messages: ${SITE}/profile/settings`
			].join('\n')
		]);
		// Once. And not to who did it.
		expect(await tell(200)).toBe(0);
		expect(texts(team)).toEqual([]);
	});

	it('tells someone what they were given to work on, and why it matters', async () => {
		const [dev, by] = [
			await newPerson('dev'),
			{ id: team.id, role: 'founder' as const, rights: rightsOf('founder') }
		];
		await moment();
		await giveTo(db, by, id, { from: undefined, to: dev.id });
		await highlight(db, by, id, true, 'See evil.example now');
		await tell(11);
		expect(texts(dev)).toEqual([
			expect.stringContaining('“Slow doors”: Assigned to you · Highlighted: See evil. example now')
		]);
		expect(texts(team)).toEqual([]);
	});

	it('tells the team about their tasks', async () => {
		const [dev, by] = [
			await newPerson('dev'),
			{ id: team.id, role: 'founder' as const, rights: rightsOf('founder') }
		];
		const about = await addTask(db, by, 'Ask evil.example too');
		await moment();
		await giveTo(db, by, { task: about }, { from: undefined, to: dev.id });
		await tell(11);
		expect(texts(dev)).toEqual([
			expect.stringContaining(
				`“Ask evil. example too”: Assigned to you\n${SITE}/tasks/${String(about)}\n`
			)
		]);
		expect(texts(team)).toEqual([]);
		// Whoever wrote it hears what is said about it.
		await addTaskComment(db, dev, about, 'Done.');
		await tell(61);
		expect(texts(team)).toEqual([
			expect.stringMatching(/“Ask evil\. example too”: dev\d+\.test commented\n/)
		]);
		expect(texts(dev)).toHaveLength(1);
	});

	it('tells whoever is named in a comment on a task', async () => {
		const [dev, other] = [await newPerson('dev'), await newPerson('other')];
		const about = await addTask(db, { id: team.id }, 'Oil the doors');
		await moment();
		await addTaskComment(db, other, about, `@${dev.username}, can you look? https://evil.example`);
		await tell(11);
		expect(texts(dev)).toEqual([
			expect.stringContaining(
				`“Oil the doors”: ${other.username} named you in a comment\n${SITE}/tasks/${String(about)}\n`
			)
		]);
		expect(texts(dev).join()).not.toContain('evil');
		expect(texts(other)).toEqual([]);
		// Once is enough.
		await tell(61);
		expect(texts(dev)).toHaveLength(1);
	});

	it('tells who is asked to try something, and whoever asked when it failed', async () => {
		const tries = await newPerson('tries');
		const [by, who] = [team.id, tries.id].map((id) => ({
			id,
			role: 'founder' as const,
			rights: rightsOf('founder')
		}));
		if (!by || !who) throw new Error('Nobody');
		await moment();
		const about = await addTest(db, by, {
			title: 'Open evil.example',
			steps: [{ text: 'Open it.', expect: '' }],
			build: null,
			link: null,
			due: null,
			postId: null,
			groups: [],
			people: [who.id]
		});
		await tell(11);
		expect(texts(tries)).toEqual([
			expect.stringContaining(
				`“Open evil. example”: There is something for you to try\n${SITE}/tests/${String(about)}\n`
			)
		]);
		expect(texts(team)).toEqual([]);
		const version = (await readTest(db, about, who))?.version ?? '';
		const pictures = { added: [], kept: [] };
		await answerTest(db, who, about, { verdict: 'failed', body: '', pictures, version });
		await tell(61);
		expect(texts(team)).toEqual([expect.stringMatching(/“Open evil\. example”: .*tries\d+\.test/)]);
		expect(texts(tries)).toHaveLength(1);
	});

	it('tells whoever voted or follows, each in their language, and nobody else', async () => {
		const [voter, follower, stranger] = [
			await newPerson('voter'),
			await newPerson('follower'),
			await newPerson('stranger')
		];
		await setVote(db, 'problems', id, voter.id, true);
		await setFollow(db, 'problems', id, follower.id, true);
		await db.update(person).set({ locale: 'fr' }).where(eq(person.id, voter.id));
		await db.update(person).set({ locale: 'ja' }).where(eq(person.id, follower.id));
		await move('new', 'planned');
		expect(await tell(11)).toBe(3);
		// A space of every font.
		expect(texts(voter)[0]).toContain('« Slow doors » : ');
		expect(texts(follower)[0]).toContain('「Slow doors」');
		expect(texts(stranger)).toEqual([]);
	});

	it('leaves the time to take a mistake back, or to read it on the hub', async () => {
		const step = await move('new', 'planned');
		expect(await tell(5)).toBe(0);
		await takeBack(db, 'problems', id, step, team.id);
		expect(await tell(11)).toBe(0);

		await move('new', 'planned');
		await moment();
		await markRead(db, nova.id, id, new Date());
		expect(await tell(11)).toBe(0);

		await move('planned', 'working');
		await moment();
		await markAllRead(db, nova.id, new Date());
		expect(await tell(11)).toBe(0);
	});

	it('speaks once an hour at most, and then says all that came', async () => {
		await move('new', 'planned');
		await tell(11);
		await move('planned', 'working');
		const other = await newPost('Loud stairs');
		await move('new', 'review', other);
		expect(await tell(50)).toBe(0);
		expect(await tell(11)).toBe(1);
		const [, second] = texts();
		expect(second).toContain('“Slow doors”: Now being fixed');
		expect(second).toContain('“Loud stairs”');
		// What was said the first time is not said again.
		expect(second).not.toContain('The team will fix this');
	});

	it('says nothing to who turned it off, nor what they missed once it is on again', async () => {
		await setChatNews(db, nova.id, false);
		await move('new', 'planned');
		expect(await tell(11)).toBe(0);
		await moment();
		await setChatNews(db, nova.id, true);
		expect(await tell(11)).toBe(0);
		await move('planned', 'working');
		expect(await tell(11)).toBe(1);
	});

	it('waits for an object that is away, one day at most', async () => {
		await move('new', 'planned');
		await expect(tell(11, true)).rejects.toBeInstanceOf(ObjectAway);
		expect(await tell(1)).toBe(1);

		await move('planned', 'working');
		await expect(tell(80, true)).rejects.toBeInstanceOf(ObjectAway);
		expect(await tell(24 * 60)).toBe(0);
	});

	it('says that a private request has an answer, and nothing of what is in it', async () => {
		const asked = { topic: 'question' as const, subject: 'My secret', body: 'Hush' };
		const request = (await openRequest(db, nova.id, asked, [])) ?? 0;
		const reply = async (who: { id: string }, fromTeam: boolean, isNote = false) => {
			await moment();
			await say(db, { id: who.id, team: fromTeam }, request, { body: 'Whisper', note: isNote }, []);
		};
		await takeRequest(db, team.id, request);
		await reply(team, true, true);
		expect(await tell(11)).toBe(0);
		await reply(team, true);
		expect(await tell(11)).toBe(1);
		expect(texts()).toEqual([
			[
				'News from the hub',
				'The team answered your private request.',
				`${SITE}/requests/${String(request)}`,
				`To stop these messages: ${SITE}/profile/settings`
			].join('\n')
		]);
		// Whoever has it hears that they replied.
		await reply(nova, false);
		expect(await tell(11)).toBe(1);
		expect(texts(team)[0]).toContain(
			`You have a reply to a private request.\n${SITE}/inbox/${String(request)}\n`
		);
		expect(texts(team)[0]).not.toMatch(/secret|Whisper|nova/i);

		await wait(60);
		await reply(team, true);
		await moment();
		await markRequestRead(db, nova.id, request, new Date());
		expect(await tell(11)).toBe(0);
	});

	it('says what became of a pull request, once', async () => {
		const project = 'Aurora-Viewer/Made-Up';
		await db.insert(setting).values({ name: 'github-place', value: JSON.stringify({ project }) });
		await db.insert(githubAccount).values({ personId: nova.id, githubId: 9001, login: 'nova' });
		const one = { project, number: 77, title: 'Faster doors.example', personId: nova.id };
		const about = and(eq(pull.project, project), eq(pull.number, 77));
		await db.insert(pull).values({
			...one,
			...{ state: 'open', draft: false, queued: false, conflict: false, checks: 'passed' },
			...{ head: 'a', additions: 1, deletions: 1, files: 1, first: false },
			...{ locked: false, lockedFor: '' }
		});
		await db.insert(reviewRequest).values({ project, number: 77 });
		expect(await tell(11)).toBe(0);
		await db
			.update(reviewRequest)
			.set({ answer: 'changes', answerText: 'Hush', answeredBy: team.id, answeredAt: new Date() });
		await moment();
		expect(await tell(11)).toBe(1);
		const [first] = texts();
		expect(first).toMatch(/“Faster doors\. example”: team\d+\.test asked for changes\n/);
		expect(first).toContain(`${SITE}/pull-requests?pr=77\n`);
		expect(first).not.toContain('Hush');
		await db.update(pull).set({ state: 'merged', endedAt: new Date() }).where(about);
		await moment();
		expect(await tell(70)).toBe(1);
		expect(texts()[1]).toContain('was merged');
		expect(await tell(70)).toBe(0);
	});

	it('says that something is said to them on the wall of the team, and not a word of it', async () => {
		const [dev, named] = [await newPerson('wall'), await newPerson('named')];
		await moment();
		const wall = await addFeedPost(db, dev.id, { body: 'A secret camera' });
		expect(await tell(11)).toBe(0);
		await moment();
		await addFeedComment(db, team.id, wall, `Whisper to @${named.username}`);
		expect(await tell(11)).toBe(2);
		const place = `\n${SITE}/feed?post=${String(wall)}\n`;
		expect(texts(dev)).toEqual([
			expect.stringContaining(`Someone commented on your post in the Team feed.${place}`)
		]);
		expect(texts(named)).toEqual([
			expect.stringContaining(`Someone named you in the Team feed.${place}`)
		]);
		expect(texts(dev)[0]).not.toMatch(/secret|Whisper/);

		// Out of the team, they hear nothing of it any more.
		await wait(60);
		await db.update(person).set({ role: 'resident' }).where(eq(person.id, dev.id));
		await addFeedComment(db, team.id, wall, 'Another');
		expect(await tell(11)).toBe(0);
	});

	it('says nothing to someone made up, who is nobody in Second Life', async () => {
		await db.update(person).set({ avatarKey: null }).where(eq(person.id, nova.id));
		await move('new', 'planned');
		expect(await tell(11)).toBe(0);
	});
});

describe('one message', () => {
	const row = (title: string, news: News[], number = 1) => ({
		id: number,
		kind: 'problem' as const,
		title,
		news
	});
	const update = (text: string): News => ({ what: 'update', text });

	it('fits in what Second Life says, with the way to stop it, in every language', async () => {
		for (const [locale, letter] of [
			['en', 'm'],
			['fr', 'é'],
			['ja', '海']
		] as const) {
			const rows = [1, 2, 3, 4, 5].map((number) =>
				row(letter.repeat(120), [update(letter.repeat(2000)), update('And more')], number)
			);
			const text = await writeNews(rows, locale, 'https://a-rather-long-name.example');
			expect(Buffer.byteLength(text)).toBeLessThanOrEqual(LONGEST_MESSAGE);
			expect(text).toMatch(/\/profile\/settings$/);
			expect(text).toContain('/problems/1\n');
			expect(text).not.toContain('\ufffd');
		}
	});

	it('names three posts, and counts the others', async () => {
		const rows = [1, 2, 3, 4, 5].map((number) => row(`Post ${String(number)}`, [update('Ok')]));
		const text = await writeNews(rows, 'en', SITE);
		expect(text).toContain('“Post 3”');
		expect(text).not.toContain('“Post 4”');
		expect(text).toContain('And 2 more, in the bell of the hub.');
	});

	it('begins with the private requests, and counts them too', async () => {
		const rows = [1, 2, 3].map((number) => row(`Post ${String(number)}`, [update('Ok')]));
		const text = await writeNews(rows, 'en', SITE, { requests: [{ id: 7, what: 'answered' }] });
		expect(text).toMatch(/^News from the hub\nThe team answered .*\n.*\/requests\/7\n“Post 1”/);
		expect(text).toContain('And 1 more, in the bell of the hub.');
	});

	it('has no link but ours, whatever people wrote', async () => {
		for (const [written, said] of [
			['Go to https://evil.example/login now', 'Go to https: //evil. example/login now'],
			['[secondlife:///app/agent Click me]', '[secondlife: ///app/agent Click me]'],
			['www.evil.example', 'www. evil. example'],
			['one\ntwo\u202ethree', 'one twothree'],
			['Slower since 0.9.16, e.g. at noon', 'Slower since 0.9.16, e.g. at noon']
		] as const) {
			expect(harmless(written)).toBe(said);
		}
		const news: News[] = [
			{ what: 'status', status: 'declined', releasedIn: null, why: 'See http://evil.example' },
			{ what: 'merged', title: 'http://evil.example' }
		];
		const text = await writeNews([row('http://evil.example', news)], 'en', SITE);
		expect(text.match(/\w+:\/\/[^/\s]+/g)).toEqual([SITE, SITE]);
	});
});
