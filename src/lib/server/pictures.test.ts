import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { LARGEST_SIDE, MOST_PICTURES } from '../board.ts';
import { addComment, editComment, readComments, removeComment } from './comments.ts';
import type { Database } from './db/index.ts';
import { comment, person, picture, post } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import {
	checkPictures,
	makeAgain,
	PICTURES_AN_HOUR,
	readPicture,
	readPictures,
	type ReadyPicture
} from './pictures.ts';

const plain = (width: number, height: number) =>
	sharp({ create: { width, height, channels: 3, background: '#8b5cf6' } });
const bytes = (words: string) => new TextEncoder().encode(words);

describe('a picture', () => {
	it('is made again, without what was hidden in it', async () => {
		const taken = await plain(300, 200)
			.withExif({ IFD0: { Copyright: 'someone', ImageDescription: 'at home' } })
			.jpeg()
			.toBuffer();
		expect((await sharp(taken).metadata()).exif).toBeDefined();

		const made = await makeAgain(taken);
		expect(made).toMatchObject({ width: 300, height: 200, adult: false });
		for (const size of ['large', 'small', 'blurred'] as const) {
			const read = await sharp(made?.[size]).metadata();
			expect(read.format).toBe('webp');
			expect(read.exif ?? read.xmp ?? read.icc ?? read.iptc).toBeUndefined();
		}
	});

	it('can be made on this machine', async () => {
		await expect(checkPictures()).resolves.toBeUndefined();
	});

	it('stands the way it was taken', async () => {
		const onItsSide = await plain(300, 200).withMetadata({ orientation: 6 }).jpeg().toBuffer();
		expect(await makeAgain(onItsSide)).toMatchObject({ width: 200, height: 300 });
	});

	it('can come in each format people paste', async () => {
		for (const file of [
			await plain(40, 30).png().toBuffer(),
			await plain(40, 30).webp().toBuffer(),
			await plain(40, 30).gif().toBuffer(),
			await plain(40, 30).avif().toBuffer()
		]) {
			expect(await makeAgain(file)).toMatchObject({ width: 40, height: 30 });
		}
	});

	it('is never too large, and its small copies are small', async () => {
		const made = await makeAgain(await plain(4000, 1000).png().toBuffer());
		expect(made).toMatchObject({ width: LARGEST_SIDE, height: LARGEST_SIDE / 4 });
		expect(await sharp(made?.small).metadata()).toMatchObject({ width: 800, height: 200 });
		expect(await sharp(made?.blurred).metadata()).toMatchObject({ width: 32, height: 8 });
	});

	it('is refused when it is something else', async () => {
		const drawing = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"></svg>';
		const cut = (await plain(400, 400).png().toBuffer()).subarray(0, 60);
		for (const file of [bytes(drawing), bytes('%PDF-1.7'), bytes('hello'), bytes(''), cut]) {
			expect(await makeAgain(file)).toBeUndefined();
		}
		// A few kilobytes that would open into gigabytes.
		const huge = await plain(9000, 9000).png({ compressionLevel: 9 }).toBuffer();
		expect(await makeAgain(huge)).toBeUndefined();
	});
});

describe('the pictures of a form', () => {
	const form = async (count: number, more: [string, string][] = []) => {
		const sent = new FormData();
		const file = new Uint8Array(await plain(20, 10).png().toBuffer());
		for (let place = 0; place < count; place++) {
			sent.append('picture', new File([file], `${String(place)}.png`));
		}
		for (const [name, value] of more) sent.append(name, value);
		return sent;
	};

	it('are read with their marks', async () => {
		const sent = await readPictures(await form(3, [['adult', '1']]), 'someone');
		expect('added' in sent && sent.added.map((one) => one.adult)).toEqual([false, true, false]);
		const all = await readPictures(await form(2, [['adult', 'all']]), 'someone');
		expect('added' in all && all.added.map((one) => one.adult)).toEqual([true, true]);
		expect(await readPictures(await form(0), 'someone')).toEqual({ added: [], kept: [] });
	});

	it('are refused by their name, or when there are too many', async () => {
		const wrong = new FormData();
		wrong.append('picture', new File(['hello'], 'notes.txt'));
		expect(await readPictures(wrong, 'someone')).toEqual({ why: 'picture', name: 'notes.txt' });
		expect(await readPictures(await form(MOST_PICTURES + 1), 'someone')).toEqual({
			why: 'pictures'
		});
	});

	it('stop after a while, even the refused ones, and only for who sends them', async () => {
		const wrong = new FormData();
		wrong.append('picture', new File(['hello'], 'notes.txt'));
		for (let sent = 0; sent < PICTURES_AN_HOUR; sent++) await readPictures(wrong, 'too quick');
		expect(await readPictures(wrong, 'too quick')).toEqual({ why: 'too-many', minutes: 60 });
		expect(await readPictures(wrong, 'another')).toMatchObject({ why: 'picture' });
	});
});

describe('the pictures of a comment', () => {
	let db: Database;
	let postId: number;
	let mine: string;
	let red: ReadyPicture;
	beforeAll(async () => {
		db = await openForTests();
		const [someone] = await db
			.insert(person)
			.values({ username: 'someone' })
			.returning({ id: person.id });
		mine = someone?.id ?? '';
		const [own] = await db
			.insert(post)
			.values({ kind: 'problem', title: 'Mine', body: 'x', authorId: mine })
			.returning({ id: post.id });
		postId = own?.id ?? 0;
		const made = await makeAgain(await plain(40, 30).png().toBuffer());
		if (!made) throw new Error('No picture');
		red = made;
	}, 60_000);

	it('stay in their order, change with it, and go with it', async () => {
		const add = { ...red, adult: true };
		await addComment(db, 'problems', postId, mine, '', [red, add]);
		const read = async () => (await readComments(db, postId, 10, mine)).rows[0];
		const first = await read();
		expect(first?.pictures.map((one) => one.adult)).toEqual([false, true]);
		const id = first?.id ?? 0;
		const [one, two] = first?.pictures ?? [];
		expect((await readPicture(db, one?.id ?? '', 'large'))?.length).toBe(red.large.length);

		// Nothing changed: it is not "edited".
		const same = (first?.pictures ?? []).map(({ id: which, adult }) => ({ id: which, adult }));
		await editComment(db, postId, id, mine, '', { added: [], kept: same });
		expect(await read()).toMatchObject({ edited: false });

		await editComment(db, postId, id, mine, '', {
			added: [red],
			kept: [
				{ id: two?.id ?? '', adult: false },
				{ id: '00000000-0000-4000-8000-000000000000', adult: true }
			]
		});
		const after = await read();
		expect(after).toMatchObject({ edited: true });
		expect(after?.pictures).toHaveLength(2);
		expect(after?.pictures[0]).toMatchObject({ id: two?.id, adult: false });
		expect(await readPicture(db, one?.id ?? '', 'large')).toBeUndefined();

		// Nobody sees the pictures of a removed comment, not even with their address.
		await removeComment(db, postId, id, mine);
		expect(await read()).toMatchObject({ removed: true, pictures: [] });
		expect(await readPicture(db, two?.id ?? '', 'small')).toBeUndefined();
		await db.delete(comment);
		expect(await db.$count(picture)).toBe(0);
	});
});
