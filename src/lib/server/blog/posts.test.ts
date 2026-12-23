import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BlogSettings } from '../../blog.ts';
import type { Locale } from '../../i18n/index.ts';
import { rightsOf, type Role } from '../../roles.ts';
import { readActivity } from '../activity.ts';
import type { Database } from '../db/index.ts';
import { blogPost, change, person } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { readPicture } from '../pictures.ts';
import { collectData, deleteAccount } from '../profile.ts';
import {
	addBlogPicture,
	addBlogPost,
	addBlogText,
	eraseRemovedFromBlog,
	isBlogTextRemoved,
	publishBlogPost,
	putBlogPostBack,
	readBlogAuthors,
	readBlogList,
	readBlogPictures,
	readBlogPost,
	readBlogPreview,
	readBlogSettings,
	readBlogText,
	readRemovedBlogPost,
	removeBlogPost,
	removeBlogText,
	saveBlogSettings,
	saveBlogText,
	unpublishBlogPost
} from './posts.ts';
import { readBlogPicture, readSitePosts, startOf } from './site.ts';

let db: Database;
let turn = 0;
type Someone = Awaited<ReturnType<typeof newPerson>>;
let tilda: Someone;
let marlow: Someone;

async function newPerson(role: Role) {
	const username = `blog${String(++turn)}.test`;
	const [one] = await db.insert(person).values({ username, role }).returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}

beforeAll(async () => {
	db = await openForTests();
}, 60_000);
beforeEach(async () => {
	await db.delete(blogPost);
	await db.delete(change);
	tilda = await newPerson('community');
	marlow = await newPerson('manager');
});

const HUB = 'https://hub.example';
const MINUTE = 60_000;
// 10:00 in Paris.
const START = Date.parse('2027-01-08T09:00:00Z');
const at = (minutes: number) => new Date(START + minutes * MINUTE);
const file = new Uint8Array([1]);
const drawn = { adult: false, width: 4, height: 3, large: file, small: file, blurred: file };

/** Writes in one language, over what is there. */
async function write(id: number, title: string, body = 'Text', language: Locale = 'en', when = 0) {
	const before = await readBlogText(db, id, language);
	const version = before?.version ?? '';
	return saveBlogText(db, id, { language, title, body, version }, at(when));
}
async function draft(title = 'A title', by = tilda, when = 0) {
	const id = await addBlogPost(db, by, at(when));
	await write(id, title, 'Text', 'en', when);
	return id;
}
/** Changes some of what the second step shows. */
async function settle(
	id: number,
	changes: Partial<BlogSettings>,
	when = 1,
	cover?: Parameters<typeof saveBlogSettings>[3]['cover']
) {
	const before = await readBlogSettings(db, id, at(when));
	if (!before) throw new Error('No post');
	const settings = { ...before, slug: undefined, ...changes };
	const kept = { version: before.version, cover: cover ?? { id: before.cover?.id ?? '' } };
	return saveBlogSettings(db, id, settings, kept, at(when));
}
const publish = (id: number, when = 2, on?: Date) => publishBlogPost(db, tilda, id, on, at(when));
const slugAt = async (id: number, when = 2) => (await readBlogSettings(db, id, at(when)))?.slug;
const onSite = async (when: number) => (await readSitePosts(db, HUB, at(when))).posts;
const log = async () =>
	(await readActivity(db, 20)).rows.flatMap(({ deed }) => (deed.is === 'blog' ? [deed] : []));
const search = (when: number, more = {}) =>
	readBlogList(db, { text: '', state: undefined, rows: 20, ...more }, at(when));

describe('writing', () => {
	it('starts one empty draft and not two', async () => {
		const id = await addBlogPost(db, tilda, at(0));
		expect(await addBlogPost(db, tilda, at(1))).toBe(id);
		expect(await addBlogPost(db, marlow, at(1))).not.toBe(id);
		await write(id, 'Started');
		expect(await addBlogPost(db, tilda, at(2))).not.toBe(id);
	});

	it('never writes over what someone else changed', async () => {
		const id = await draft('First');
		const seen = (await readBlogText(db, id, 'en'))?.version ?? '';
		await write(id, 'Second', 'Text', 'en', 1);
		const mine = { language: 'en' as const, title: 'Mine', body: 'Text' };
		expect(await saveBlogText(db, id, { ...mine, version: seen }, at(2))).toBe('changed');
		expect((await readBlogText(db, id, 'en'))?.title).toBe('Second');
		expect(await saveBlogText(db, 999_999, { ...mine, version: seen })).toBe('gone');

		const settings = await readBlogSettings(db, id);
		await settle(id, { tags: ['one'] }, 3);
		const old = { version: settings?.version ?? '', cover: { id: '' } };
		if (settings) expect(await saveBlogSettings(db, id, settings, old, at(4))).toBe('changed');
	});

	it('has other languages, that come and go', async () => {
		const id = await draft();
		await addBlogText(db, id, 'fr', at(1));
		await write(id, 'Un titre', 'Un texte', 'fr', 1);
		expect((await readBlogPost(db, id))?.versions).toMatchObject([
			{ language: 'en', whole: true, length: 1 },
			{ language: 'fr', whole: true, length: 2 }
		]);
		expect(await removeBlogText(db, id, 'en', at(2))).toBe(false);
		expect(await removeBlogText(db, id, 'fr', at(2))).toBe(true);
		expect(await readBlogText(db, id, 'fr')).toBeUndefined();
		expect(await isBlogTextRemoved(db, id, 'fr', at(3))).toBe(true);
		// Undo.
		await addBlogText(db, id, 'fr', at(3));
		expect((await readBlogText(db, id, 'fr'))?.title).toBe('Un titre');
		// An hour later, it is gone for good.
		await removeBlogText(db, id, 'fr', at(4));
		expect(await isBlogTextRemoved(db, id, 'fr', at(70))).toBe(false);
		await addBlogText(db, id, 'fr', at(70));
		expect((await readBlogText(db, id, 'fr'))?.title).toBe('');
	});

	it('shows as the author only who can write the blog', async () => {
		const id = await draft();
		const quinn = await newPerson('moderator');
		const names = (await readBlogAuthors(db, tilda.id)).map((one) => one.username);
		expect(names[0]).toBe(tilda.username);
		expect(names).toContain(marlow.username);
		expect(names).not.toContain(quinn.username);
		await settle(id, { author: marlow.id }, 1);
		expect((await readBlogSettings(db, id))?.authorName).toBe(marlow.username);
		await settle(id, { author: quinn.id }, 2);
		expect((await readBlogSettings(db, id))?.authorName).toBeUndefined();
	});

	it('takes so many pictures, and forgets those that are in no text any more', async () => {
		const id = await draft();
		const [first, last] = [
			await addBlogPicture(db, id, drawn, at(0)),
			await addBlogPicture(db, id, drawn, at(0))
		];
		if (typeof first === 'string' || typeof last === 'string') throw new Error('No picture');
		await write(id, 'A title', `![](picture:${first.id})`);
		expect(await readBlogPictures(db, id)).toHaveLength(2);
		await addBlogPicture(db, id, drawn, at(70));
		expect((await readBlogPictures(db, id)).map((one) => one.id)).not.toContain(last.id);
		for (let one = 2; one < 40; one += 1) await addBlogPicture(db, id, drawn, at(71));
		expect(await addBlogPicture(db, id, drawn, at(72))).toBe('pictures');

		// The picture of another post is not in this one.
		const other = await draft('Other');
		await write(other, 'Other', `Words\n\n![](picture:${first.id})`, 'en', 1);
		expect((await readBlogPreview(db, other, 'en'))?.written).toMatchObject([
			{ kind: 'paragraph' }
		]);
		expect(await settle(other, {}, 2, { id: first.id })).toMatchObject({ cover: '' });
	});
});

describe('the address', () => {
	it('follows the day and the title until the first publishing, then never changes', async () => {
		const id = await draft('Aurora 0.9.16');
		expect(await slugAt(id)).toBe('2027-01-08-aurora-0-9-16');
		// Half past midnight in Paris is the day before in London.
		const night = new Date('2027-01-09T23:30:00Z');
		await publish(id, 2, night);
		expect(await slugAt(id)).toBe('2027-01-10-aurora-0-9-16');
		await write(id, 'Aurora 0.9.17', 'Text', 'en', 3);
		expect(await slugAt(id, 3)).toBe('2027-01-10-aurora-0-9-17');
		await unpublishBlogPost(db, tilda, id, at(4));
		expect(await slugAt(id, 4)).toBe('2027-01-08-aurora-0-9-17');

		await publish(id, 5);
		await write(id, 'Another title', 'Text', 'en', 6);
		await settle(id, { slug: 'mine' }, 7);
		await unpublishBlogPost(db, tilda, id, at(8));
		await settle(id, { slug: 'mine' }, 9);
		await publish(id, 60 * 24 * 9);
		expect(await slugAt(id, 60 * 24 * 9)).toBe('2027-01-08-aurora-0-9-17');
	});

	it('can be chosen, and is never the one of another post', async () => {
		const [one, two, three] = [await draft('Same'), await draft('Same'), await draft('Same')];
		await publish(one);
		await publish(two);
		expect([await slugAt(one), await slugAt(two)]).toEqual([
			'2027-01-08-same',
			'2027-01-08-same-2'
		]);
		expect(await settle(three, { slug: '2027-01-08-same' }, 3)).toBe('slug');
		await settle(three, { slug: 'my-own' }, 4);
		await publish(three, 5);
		expect(await slugAt(three)).toBe('my-own');
	});
});

describe('publishing', () => {
	it('needs a title and a text in English, and a time that is not over', async () => {
		const id = await addBlogPost(db, tilda, at(0));
		expect(await publish(id)).toBe('title');
		await write(id, 'A title', '');
		expect(await publish(id)).toBe('text');
		await write(id, 'A title', 'Text', 'en', 1);
		expect(await publish(id, 2, at(1))).toBe('past');
		expect(await publish(id)).toBe('done');
		expect(await publish(id, 3)).toBe('changed');
		// What is on the site never comes to nothing.
		expect(await write(id, '', 'Text', 'en', 4)).toBe('title');
		expect(await write(id, 'A title', '', 'en', 4)).toBe('text');
	});

	it('appears by itself when its time comes, and goes when someone takes it off', async () => {
		const id = await draft('To come');
		await publish(id, 2, at(60));
		expect(await onSite(59)).toEqual([]);
		expect(await onSite(60)).toMatchObject([
			{ slug: '2027-01-08-to-come', date: at(60).toISOString() }
		]);
		expect((await search(59)).rows).toMatchObject([{ state: 'scheduled' }]);
		expect((await search(60)).rows).toMatchObject([{ state: 'published' }]);
		await unpublishBlogPost(db, tilda, id, at(61));
		expect(await onSite(62)).toEqual([]);
		expect((await log()).map(({ did }) => did)).toEqual(['taken-off', 'scheduled']);
	});

	it('deletes a draft only, and gives it back for an hour', async () => {
		const id = await draft('Not this one');
		await publish(id);
		expect(await removeBlogPost(db, tilda, id, at(3))).toBe(false);
		await unpublishBlogPost(db, tilda, id, at(4));
		expect(await removeBlogPost(db, tilda, id, at(5))).toBe(true);
		expect(await readBlogPost(db, id)).toBeUndefined();
		expect((await search(6)).rows).toEqual([]);
		expect((await log())[0]).toMatchObject({
			did: 'deleted',
			title: 'Not this one',
			deleted: true
		});

		expect(await readRemovedBlogPost(db, marlow.id, id, at(6))).toBeUndefined();
		expect(await putBlogPostBack(db, marlow, id, at(6))).toBe(false);
		expect(await readRemovedBlogPost(db, tilda.id, id, at(6))).toEqual({
			id,
			title: 'Not this one'
		});
		expect(await putBlogPostBack(db, tilda, id, at(6))).toBe(true);
		expect((await log())[0]).toMatchObject({ did: 'deleted', undone: true, deleted: false });
		await removeBlogPost(db, tilda, id, at(7));
		expect(await putBlogPostBack(db, tilda, id, at(70))).toBe(false);
		await eraseRemovedFromBlog(db, at(70));
		expect(await db.$count(blogPost, eq(blogPost.id, id))).toBe(0);
	});
});

it('lists the drafts, then what is to come, then what is out', async () => {
	const [out, old, later, soon] = [
		await draft('Out'),
		await draft('Old', tilda, 1),
		await draft('Later', tilda, 2),
		await draft('Soon', tilda, 3)
	];
	await draft('Draft', tilda, 4);
	await publish(old, 5);
	await publish(out, 6);
	await publish(later, 7, at(600));
	await publish(soon, 7, at(500));
	const titles = async (more = {}) => (await search(10, more)).rows.map(({ title }) => title);
	expect(await titles()).toEqual(['Draft', 'Soon', 'Later', 'Out', 'Old']);
	expect(await titles({ state: 'scheduled' })).toEqual(['Soon', 'Later']);
	expect(await titles({ text: 'ou' })).toEqual(['Out']);
	expect(await titles({ text: '%' })).toEqual([]);
	expect(await search(10, { rows: 2 })).toMatchObject({ more: true, total: 5 });
});

describe('what the site gets', () => {
	it('is what the hub drew, with nothing about people but a name', async () => {
		const id = await draft('Sky');
		const added = await addBlogPicture(db, id, drawn, at(0));
		if (typeof added === 'string') throw new Error(added);
		await write(id, 'Sky', `## New\n\n<b>Clouds</b>\n\n![A hill](picture:${added.id})`, 'en', 1);
		await addBlogText(db, id, 'fr', at(1));
		await addBlogText(db, id, 'ja', at(1));
		await write(id, 'Le ciel', 'Des nuages', 'fr', 1);
		// Without a text, readers get the English one.
		await write(id, '空', '', 'ja', 1);
		const settings = { tags: ['sky'], free: true, kind: 'news', coverSays: 'Hills' } as const;
		const saved = await settle(id, { ...settings, tags: ['sky'], summaries: { fr: 'Court' } }, 2, {
			made: drawn
		});
		if (typeof saved === 'string') throw new Error(saved);
		await publish(id, 3);
		const all = await readSitePosts(db, HUB, at(4));
		const image = `${HUB}/pictures/${added.id}/large`;
		expect(all).toEqual({
			version: 1,
			posts: [
				{
					slug: '2027-01-08-sky',
					kind: 'news',
					date: at(3).toISOString(),
					changed: at(3).toISOString(),
					author: tilda.username,
					byTeam: false,
					tags: ['sky'],
					freeToShare: true,
					cover: {
						url: `${HUB}/pictures/${saved.cover}/large`,
						description: 'Hills',
						width: 4,
						height: 3
					},
					languages: {
						en: {
							title: 'Sky',
							summary: '<b>Clouds</b>',
							html: `<h2>New</h2><p>&lt;b&gt;Clouds&lt;/b&gt;</p><figure><img src="${image}" alt="A hill" width="4" height="3" loading="lazy"></figure>`
						},
						fr: { title: 'Le ciel', summary: 'Court', html: '<p>Des nuages</p>' }
					}
				}
			]
		});
		expect(JSON.stringify(all)).not.toContain(tilda.id);
		await write(id, 'Sky', 'Shorter', 'en', 9);
		expect((await onSite(10))[0]?.changed).toBe(at(9).toISOString());
	});

	it('has a start of the text when there is no summary', () => {
		expect(startOf('Short')).toBe('Short');
		const start = startOf('A few words. '.repeat(40));
		expect(start.length).toBeLessThanOrEqual(201);
		expect(start).toMatch(/(A|few|words)…$/);
		expect(startOf('空'.repeat(300))).toBe(`${'空'.repeat(200)}…`);
	});

	it('opens the pictures of a post with it, and closes them again', async () => {
		const id = await draft('Sky');
		const added = [
			await addBlogPicture(db, id, drawn, at(0)),
			await addBlogPicture(db, id, drawn, at(0))
		];
		const [used = '', unused = ''] = added.map((one) => (typeof one === 'string' ? '' : one.id));
		await write(id, 'Sky', `![](picture:${used})`, 'en', 1);
		const saved = await settle(id, {}, 1, { made: drawn });
		const cover = typeof saved === 'string' ? '' : saved.cover;
		const quinn = await newPerson('moderator');
		const see = async (one: string, who: Someone | undefined, when: number) =>
			(await readBlogPicture(db, one, 'small', who, at(when)))?.open;

		for (const one of [used, cover, unused]) {
			expect(await see(one, undefined, 2)).toBeUndefined();
			expect(await see(one, quinn, 2)).toBeUndefined();
			expect(await see(one, tilda, 2)).toBe(false);
			// It is a picture of nothing else.
			expect(await readPicture(db, one, 'small', tilda.id, true)).toBeUndefined();
		}
		await publish(id, 3, at(60));
		expect(await see(used, undefined, 59)).toBeUndefined();
		expect(await see(used, undefined, 60)).toBe(true);
		expect(await see(cover, quinn, 60)).toBe(true);
		// Taken out of the text, it is not on the site.
		expect(await see(unused, undefined, 60)).toBeUndefined();
		await unpublishBlogPost(db, tilda, id, at(61));
		expect(await see(used, undefined, 62)).toBeUndefined();
		expect(await see(cover, undefined, 62)).toBeUndefined();
	});
});

it('gives people what they wrote, and keeps it when they leave', async () => {
	const [out, thrown] = [await draft('Out'), await draft('Thrown')];
	await addBlogPicture(db, out, drawn, at(0));
	await publish(out);
	await removeBlogPost(db, tilda, thrown, at(3));
	const mine = await collectData(db, tilda.id, HUB);
	expect(mine?.blogPosts).toMatchObject([
		{ addressOnTheSite: '2027-01-08-out', texts: [{ title: 'Out', body: 'Text' }] }
	]);
	expect(mine?.blogPosts?.[0]?.pictures).toHaveLength(1);
	expect((await collectData(db, marlow.id, HUB))?.blogPosts).toBeUndefined();

	await deleteAccount(db, tilda.id);
	expect(await db.$count(blogPost)).toBe(1);
	expect(await onSite(4)).toMatchObject([{ author: 'The Aurora team', byTeam: true }]);
	expect((await log())[0]?.did).toBe('deleted');
});
