import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MOST_OPEN, readInboxSearch, writeInboxSearch, type InboxSearch } from '../requests.ts';
import { rightsOf, type Role } from '../roles.ts';
import { readActivity } from './activity.ts';
import { markAllRead, readBell, readWholeBell } from './bell.ts';
import { readBoard } from './board.ts';
import type { Database } from './db/index.ts';
import { message, person, picture, request, requestRead } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { setRight } from './members.ts';
import { readPicture } from './pictures.ts';
import { collectData, deleteAccount } from './profile.ts';
import {
	closeRequest,
	countForTeam,
	eraseOldRequests,
	leaveRequest,
	markRequestRead,
	openRequest,
	readForTeam,
	readInbox,
	readMyRequest,
	readMyRequests,
	readRequestNews,
	readRequestPicture,
	reopenRequest,
	say,
	setTopic,
	takeRequest
} from './requests.ts';
import { readReply, readSavedReplies, removeReply, saveReply } from './saved-replies.ts';

let db: Database;
let turn = 0;
type Someone = Awaited<ReturnType<typeof newPerson>>;
let nova: Someone;
let other: Someone;
let moderator: Someone;
let community: Someone;

async function newPerson(role: Role = 'resident') {
	const username = `request${String(++turn)}.test`;
	const [one] = await db.insert(person).values({ username, role }).returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}

beforeAll(async () => {
	db = await openForTests();
}, 60_000);
beforeEach(async () => {
	await db.delete(request);
	nova = await newPerson();
	other = await newPerson();
	moderator = await newPerson('moderator');
	community = await newPerson('community');
});

const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse('2027-03-01T10:00:00Z');
/** So many days after the first one. */
const day = (days: number) => new Date(START + days * DAY);
const file = new Uint8Array([1]);
const drawn = { adult: false, width: 2, height: 1, large: file, small: file, blurred: file };

const ask = async (by = nova, subject = 'Two PCs', at = day(0), pictures = [drawn]) =>
	(await openRequest(
		db,
		by.id,
		{ topic: 'question', subject, body: `About **${subject}**` },
		pictures,
		at
	)) ?? 0;
const theirs = (who: Someone) => ({ id: who.id, team: false });
const forTeam = (who: Someone) => ({ id: who.id, team: true });
const reply = (id: number, at: Date, by = moderator) =>
	say(db, forTeam(by), id, { body: 'Yes, you can' }, [], at);
const goOn = (id: number, at: Date, by = nova) =>
	say(db, theirs(by), id, { body: 'And on three?' }, [], at);
const note = (id: number, at: Date, by = community) =>
	say(db, forTeam(by), id, { body: 'A secret between us', note: true }, [drawn], at);
const inbox = async (by = moderator, search: Partial<InboxSearch> = {}, now = day(20)) =>
	(await readInbox(db, by.id, { text: '', show: 'open', rows: 20, ...search }, now)).requests;

describe('a request', () => {
	it('is read by whoever wrote it, and by nobody else', async () => {
		const id = await ask();
		expect(await readMyRequest(db, nova.id, id, day(1))).toMatchObject({
			topic: 'question',
			subject: 'Two PCs',
			state: 'waiting',
			messages: [{ author: nova.username, mine: true, fromTeam: false, note: false }]
		});
		expect(await readMyRequests(db, nova.id, day(1))).toMatchObject([
			{ id, excerpt: 'About Two PCs', at: day(0) }
		]);
		// Not even someone of the team, from the pages of a resident.
		for (const who of [other, moderator]) {
			expect(await readMyRequest(db, who.id, id, day(1))).toBeUndefined();
			expect(await readMyRequests(db, who.id, day(1))).toEqual([]);
			expect(await goOn(id, day(1), who)).toBe('gone');
			expect(await closeRequest(db, theirs(who), id, day(1))).toBe(false);
		}
		expect((await readMyRequest(db, nova.id, id, day(1)))?.messages).toHaveLength(1);
	});

	it('of someone of the team is for the others of the team', async () => {
		const id = await ask(moderator);
		expect(await inbox(moderator)).toEqual([]);
		expect(await readForTeam(db, moderator.id, id, day(1))).toBeUndefined();
		expect(await reply(id, day(1), moderator)).toBe('gone');
		expect(await takeRequest(db, moderator.id, id, false, day(1))).toBe(false);
		expect(await countForTeam(db, moderator.id)).toBe(0);
		expect(await countForTeam(db, community.id)).toBe(1);
		expect(await inbox(community)).toMatchObject([{ id, author: moderator.username }]);
	});

	it('waits for whoever did not speak last', async () => {
		const id = await ask();
		await reply(id, day(1));
		expect(await readMyRequests(db, nova.id, day(2))).toMatchObject([
			{ state: 'answered', excerpt: 'Yes, you can', at: day(1) }
		]);
		await goOn(id, day(2));
		expect(await readMyRequest(db, nova.id, id, day(3))).toMatchObject({ state: 'waiting' });
	});

	it('leaves room for a few at once', async () => {
		for (let made = 0; made < MOST_OPEN; made += 1) expect(await ask()).toBeGreaterThan(0);
		expect(await ask()).toBe(0);
		expect(await ask(other)).toBeGreaterThan(0);
		const [last] = await readMyRequests(db, nova.id, day(1));
		await closeRequest(db, theirs(nova), last?.id ?? 0, day(1));
		expect(await ask()).toBeGreaterThan(0);
	});
});

describe('a note', () => {
	it('never leaves the team', async () => {
		const id = await ask();
		await reply(id, day(1));
		await note(id, day(2));
		const seen = JSON.stringify([
			await readMyRequest(db, nova.id, id, day(3)),
			await readMyRequests(db, nova.id, day(3)),
			await readWholeBell(db, nova),
			await collectData(db, nova.id, 'https://hub.example')
		]);
		expect(seen).not.toContain('secret');
		expect(seen).not.toContain(community.username);
		expect((await readForTeam(db, moderator.id, id, day(3)))?.messages).toMatchObject([
			{ note: false },
			{ note: false },
			{ note: true, author: community.username, pictures: [{}] }
		]);
	});

	it('answers nobody: the request waits as before, and nobody has it', async () => {
		const id = await ask();
		await note(id, day(1));
		expect(await inbox()).toMatchObject([{ state: 'waiting', holder: null, at: day(0) }]);
		expect(await readMyRequest(db, nova.id, id, day(1))).toMatchObject({ state: 'waiting' });
	});

	it('is not something a resident can write', async () => {
		const id = await ask();
		await say(db, theirs(nova), id, { body: 'Hello?', note: true }, [], day(1));
		expect((await readMyRequest(db, nova.id, id, day(1)))?.messages).toHaveLength(2);
	});
});

describe('the pictures', () => {
	const of = async (id: number, isNote: boolean) => {
		const [found] = await db
			.select({ id: picture.id })
			.from(picture)
			.innerJoin(message, eq(message.id, picture.messageId))
			.where(eq(message.note, isNote));
		return id && found ? found.id : '';
	};
	const sees = async (who: Someone, id: string) =>
		(await readRequestPicture(db, id, 'large', who, day(3))) !== undefined;

	it('are for whoever wrote it and for the team, and those of a note for the team', async () => {
		const id = await ask();
		await note(id, day(1));
		const [sent, noted] = [await of(id, false), await of(id, true)];
		expect(await sees(nova, sent)).toBe(true);
		expect(await sees(moderator, sent)).toBe(true);
		expect(await sees(other, sent)).toBe(false);
		expect(await sees(await newPerson('developer'), sent)).toBe(false);
		expect(await sees(nova, noted)).toBe(false);
		expect(await sees(moderator, noted)).toBe(true);
		// The door of the public ones does not open for them, even for a moderator.
		expect(await readPicture(db, sent, 'large', nova.id, true)).toBeUndefined();
	});

	it('of a note stay hidden from whoever wrote it, even with the right', async () => {
		const id = await ask(moderator);
		await note(id, day(1));
		expect(await sees(moderator, await of(id, false))).toBe(true);
		expect(await sees(moderator, await of(id, true))).toBe(false);
	});
});

describe('the inbox', () => {
	it('begins with who waits since the longest, then what was answered last', async () => {
		const second = await ask(nova, 'Second', day(2));
		const first = await ask(other, 'First', day(1));
		const answered = await ask(other, 'Answered', day(0));
		const later = await ask(nova, 'Answered later', day(0));
		await reply(answered, day(3));
		await reply(later, day(4));
		expect((await inbox()).map(({ id }) => id)).toEqual([first, second, later, answered]);
	});

	it('finds a request by its subject or its author, among those that are shown', async () => {
		const one = await ask(nova, 'A 100% free viewer', day(1));
		const two = await ask(other, 'Something else', day(2));
		await reply(two, day(3));
		await closeRequest(db, forTeam(moderator), one, day(4));
		const ids = async (search: Partial<InboxSearch>) =>
			(await inbox(moderator, search)).map(({ id }) => id);
		expect(await ids({})).toEqual([two]);
		expect(await ids({ show: 'mine' })).toEqual([two]);
		expect(await ids({ show: 'closed' })).toEqual([one]);
		expect(await ids({ show: 'closed', text: '100%' })).toEqual([one]);
		expect(await ids({ show: 'closed', text: nova.username.replace('.', ' ') })).toEqual([one]);
		expect(await ids({ show: 'closed', text: '%' })).toEqual([one]);
		expect(await ids({ text: 'free' })).toEqual([]);
	});

	it('has an address, and reads anything in it', () => {
		const search: InboxSearch = { text: 'two pcs', show: 'mine', rows: 40 };
		expect(readInboxSearch(new URLSearchParams(writeInboxSearch(search)))).toEqual(search);
		expect(writeInboxSearch({ text: '', show: 'open', rows: 20 })).toBe('');
		expect(readInboxSearch(new URLSearchParams('show=all&rows=-1'))).toEqual({
			text: '',
			show: 'open',
			rows: 20
		});
	});

	it('gives a request to who answers it first, or takes it', async () => {
		const id = await ask();
		await reply(id, day(1));
		expect(await inbox()).toMatchObject([{ holder: { username: moderator.username, mine: true } }]);
		await reply(id, day(2), community);
		expect(await inbox(community)).toMatchObject([{ holder: { mine: false } }]);
		// Someone else has it: only who saw it takes it over.
		expect(await takeRequest(db, community.id, id, false, day(3))).toBe(false);
		expect(await takeRequest(db, community.id, id, true, day(3))).toBe(true);
		expect(await leaveRequest(db, moderator.id, id, day(4))).toBe(false);
		expect(await leaveRequest(db, community.id, id, day(4))).toBe(true);
		expect(await inbox()).toMatchObject([{ holder: null }]);
		expect(await takeRequest(db, moderator.id, id, false, day(5))).toBe(true);
	});

	it('counts what waits for me: what someone else has waits for them', async () => {
		const id = await ask();
		const both = async () => [
			await countForTeam(db, moderator.id),
			await countForTeam(db, community.id)
		];
		expect(await both()).toEqual([1, 1]);
		await takeRequest(db, moderator.id, id);
		expect(await both()).toEqual([1, 0]);
		await reply(id, day(1));
		expect(await both()).toEqual([0, 0]);
		await goOn(id, day(2));
		expect(await both()).toEqual([1, 0]);
		await closeRequest(db, theirs(nova), id, day(3));
		expect(await both()).toEqual([0, 0]);
	});

	it('takes back what someone had when they do not answer any more', async () => {
		const id = await ask();
		await takeRequest(db, moderator.id, id, false, day(1));
		await db.update(person).set({ role: 'qa' }).where(eq(person.id, moderator.id));
		expect(await inbox(community)).toMatchObject([{ holder: null }]);
		expect(await countForTeam(db, community.id)).toBe(1);
		expect(await takeRequest(db, community.id, id, false, day(2))).toBe(true);

		const founder = await newPerson('founder');
		await setRight(db, founder, 'community', 'requests', false);
		expect(await inbox(founder)).toMatchObject([{ holder: null }]);
		await reply(id, day(3), founder);
		expect(await inbox(founder)).toMatchObject([{ holder: { mine: true } }]);
		await setRight(db, founder, 'community', 'requests', true);
	});

	it('changes the topic', async () => {
		const id = await ask();
		expect(await setTopic(db, moderator.id, id, 'account', day(1))).toBe(true);
		expect(await readMyRequest(db, nova.id, id, day(1))).toMatchObject({ topic: 'account' });
	});
});

describe('a request that is over', () => {
	it('says who closed it, once', async () => {
		const id = await ask();
		expect(await closeRequest(db, theirs(nova), id, day(1))).toBe(true);
		expect(await closeRequest(db, forTeam(moderator), id, day(2))).toBe(false);
		expect(await readMyRequest(db, nova.id, id, day(2))).toMatchObject({
			state: 'closed',
			closed: { at: day(1), solved: true, until: day(31) }
		});
	});

	it('is opened again by who wrote it for 30 days, by the team for longer', async () => {
		const id = await ask();
		await closeRequest(db, forTeam(moderator), id, day(1));
		expect(await reopenRequest(db, theirs(other), id, day(2))).toBe(false);
		expect(await reopenRequest(db, theirs(nova), id, day(30))).toBe(true);
		expect(await reopenRequest(db, theirs(nova), id, day(30))).toBe(false);
		await closeRequest(db, forTeam(moderator), id, day(40));
		expect((await readMyRequest(db, nova.id, id, day(71)))?.closed?.until).toBeUndefined();
		expect(await reopenRequest(db, theirs(nova), id, day(71))).toBe(false);
		expect(await reopenRequest(db, forTeam(moderator), id, day(71))).toBe(true);
	});

	it('opens again with what is said meanwhile, unless it is a note or too late', async () => {
		const id = await ask();
		await closeRequest(db, forTeam(moderator), id, day(1));
		await note(id, day(2));
		expect(await readMyRequest(db, nova.id, id, day(2))).toMatchObject({ state: 'closed' });
		expect(await goOn(id, day(2))).toBe('done');
		expect(await readMyRequest(db, nova.id, id, day(2))).toMatchObject({ state: 'waiting' });
		await closeRequest(db, forTeam(moderator), id, day(3));
		expect(await goOn(id, day(34))).toBe('closed');
	});

	it('is erased a year later, with all that was said', async () => {
		const id = await ask();
		await closeRequest(db, theirs(nova), id, day(1));
		expect(await readMyRequest(db, nova.id, id, day(365))).toBeDefined();
		// Not shown any more, whether it is erased yet or not.
		expect(await readMyRequest(db, nova.id, id, day(366))).toBeUndefined();
		expect(await readForTeam(db, moderator.id, id, day(366))).toBeUndefined();
		expect(await inbox(moderator, { show: 'closed' }, day(366))).toEqual([]);
		await eraseOldRequests(db, day(366));
		expect(await db.$count(request, eq(request.id, id))).toBe(0);
		expect(await db.$count(message, eq(message.requestId, id))).toBe(0);
	});
});

describe('the news', () => {
	const news = async (who: Someone, now = day(9)) =>
		(await readRequestNews(db, who, undefined, now)).map(({ what, at, unread, by }) => ({
			what,
			at,
			unread,
			by
		}));

	it('tell who wrote it that the team answered, once for each request', async () => {
		const id = await ask();
		expect(await news(nova)).toEqual([]);
		await reply(id, day(1));
		await reply(id, day(2));
		expect(await news(nova)).toMatchObject([{ what: 'answered', at: day(2), unread: true }]);
		expect(await news(other)).toEqual([]);
		await markRequestRead(db, nova.id, id, day(2));
		expect(await news(nova)).toMatchObject([{ unread: false }]);
		await reply(id, day(3));
		expect(await news(nova)).toMatchObject([{ at: day(3), unread: true }]);
		await markAllRead(db, nova.id, day(3));
		expect(await news(nova)).toMatchObject([{ unread: false }]);
	});

	it('tell who has it that the resident replied, since they have it', async () => {
		const id = await ask();
		await goOn(id, day(1));
		await takeRequest(db, moderator.id, id, false, day(2));
		expect(await news(moderator)).toEqual([]);
		await goOn(id, day(3));
		expect(await news(moderator)).toMatchObject([
			{ what: 'replied', at: day(3), unread: true, by: nova.username }
		]);
		expect(await news(community)).toEqual([]);
		// Their role does not open it any more.
		expect(await news({ ...moderator, rights: rightsOf('qa') })).toEqual([]);
	});

	it('are in the bell beside those of the posts', async () => {
		const id = await ask();
		await reply(id, day(1));
		expect(await readWholeBell(db, nova)).toMatchObject([
			{ kind: 'request', id, title: 'Two PCs' }
		]);
		expect(await readBell(db, nova.id)).toEqual([]);
	});
});

describe('what stays private', () => {
	it('is not in the search nor in the activity log', async () => {
		const id = await ask(nova, 'Zebra crossing');
		await reply(id, day(1));
		await setTopic(db, moderator.id, id, 'other', day(1));
		await closeRequest(db, forTeam(moderator), id, day(2));
		for (const board of ['problems', 'ideas'] as const) {
			const found = await readBoard(db, board, { text: 'zebra', sort: 'new', rows: 20 });
			expect(found.posts).toEqual([]);
		}
		expect(JSON.stringify(await readActivity(db, 50))).not.toContain('Zebra');
	});

	it('is in the data of who wrote it, signed by the team and not by its people', async () => {
		const id = await ask();
		await reply(id, day(1));
		const mine = await collectData(db, nova.id, 'https://hub.example');
		expect(mine?.requests).toMatchObject([
			{
				about: 'question',
				subject: 'Two PCs',
				address: `https://hub.example/requests/${String(id)}`,
				messages: [
					{ from: 'You', body: 'About **Two PCs**', pictures: [expect.any(String)] },
					{ from: 'The Aurora team', body: 'Yes, you can' }
				]
			}
		]);
		expect(JSON.stringify(mine)).not.toContain(moderator.username);
		for (const who of [other, moderator]) {
			const data = JSON.stringify(await collectData(db, who.id, 'https://hub.example'));
			expect(data).not.toContain('Two PCs');
		}
	});

	it('goes with the account of who wrote it, not with that of who answered', async () => {
		const id = await ask();
		await reply(id, day(1));
		await markRequestRead(db, nova.id, id, day(1));
		await deleteAccount(db, moderator.id);
		expect(await readMyRequest(db, nova.id, id, day(2))).toMatchObject({
			state: 'answered',
			messages: [{}, { author: null, fromTeam: true }]
		});
		expect(await inbox(community)).toMatchObject([{ holder: null }]);
		await deleteAccount(db, nova.id);
		expect(await db.$count(request)).toBe(0);
		expect(await db.$count(message)).toBe(0);
		expect(await db.$count(requestRead)).toBe(0);
		expect(await db.$count(picture)).toBe(0);
	});
});

describe('the saved replies', () => {
	it('are added, changed, removed and put back', async () => {
		await saveReply(db, { name: 'Version', text: 'Hi {name}, which version?' });
		await saveReply(db, { name: 'Photo', text: 'In Settings' });
		const [photo, version] = await readSavedReplies(db);
		expect([photo?.name, version?.name]).toEqual(['Photo', 'Version']);
		expect(await saveReply(db, { name: 'Your photo', text: 'In Settings' }, photo?.id)).toBe(true);
		const gone = await removeReply(db, version?.id ?? 0);
		expect(gone).toEqual({ name: 'Version', text: 'Hi {name}, which version?' });
		expect(await removeReply(db, version?.id ?? 0)).toBeUndefined();
		expect(await saveReply(db, { name: 'x', text: 'x' }, version?.id)).toBe(false);
		expect((await readSavedReplies(db)).map(({ name }) => name)).toEqual(['Your photo']);
	});

	it('need a name and a text', () => {
		expect(readReply('  A\n name ', ' Text \n')).toEqual({ name: 'A name', text: 'Text' });
		expect(readReply(' ', 'Text')).toEqual({ why: 'name' });
		expect(readReply('Name', '\u200b')).toEqual({ why: 'text' });
		expect(readReply('Name', 'x'.repeat(5001))).toEqual({ why: 'long' });
	});
});
