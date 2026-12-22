import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from './db/index.ts';
import { person, photo } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { makePhoto, PHOTO_UNDO_LASTS, putPhotoBack, readPhoto, setPhoto } from './photos.ts';

let db: Database;
let me: string;
let turn = 0;
const now = new Date('2026-06-15T12:00:00Z');
const file = (byte: number) => new Uint8Array([byte]);

async function newPerson() {
	const [one] = await db
		.insert(person)
		.values({ username: `photo${String(++turn)}.test` })
		.returning({ id: person.id });
	return one?.id ?? '';
}
const current = async () =>
	(await db.select({ id: person.photoId }).from(person).where(eq(person.id, me)))[0]?.id ?? null;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);
beforeEach(async () => {
	me = await newPerson();
});

describe('a photo', () => {
	it('is made again as a small square, without what came with it', async () => {
		const sent = await sharp({
			create: { width: 1200, height: 500, channels: 3, background: '#8b5cf6' }
		})
			.withExif({ IFD0: { Copyright: 'nova.wren' } })
			.jpeg()
			.toBuffer();
		expect(sent.includes('nova.wren')).toBe(true);
		const made = (await makePhoto(sent)) ?? file(0);
		expect(await sharp(made).metadata()).toMatchObject({ format: 'webp', width: 256, height: 256 });
		expect(Buffer.from(made).includes('nova.wren')).toBe(false);
	});

	it('is not made from something else', async () => {
		expect(await makePhoto(new TextEncoder().encode('<svg onload="x()"/>'))).toBeUndefined();
	});

	it('takes the place of the one before, which only Undo still finds', async () => {
		expect(await setPhoto(db, me, file(1), now)).toBeNull();
		const first = await current();
		expect(await setPhoto(db, me, file(2), now)).toBe(first);
		const second = await current();
		expect([...((await readPhoto(db, second ?? '')) ?? [])]).toEqual([2]);
		expect(await readPhoto(db, first ?? '')).toBeUndefined();

		expect(await putPhotoBack(db, me, first, now)).toBe(true);
		expect(await current()).toBe(first);
		expect(await readPhoto(db, second ?? '')).toBeUndefined();
	});

	it('goes away, and Undo after the first one means none', async () => {
		await setPhoto(db, me, file(1), now);
		const first = await current();
		expect(await setPhoto(db, me, null, now)).toBe(first);
		expect(await current()).toBeNull();
		await putPhotoBack(db, me, first, now);
		expect(await current()).toBe(first);
		await putPhotoBack(db, me, null, now);
		expect(await current()).toBeNull();
	});

	it('that is not used any more is erased, and those in use never are', async () => {
		await setPhoto(db, me, file(1), now);
		const first = await current();
		await setPhoto(db, me, file(2), now);
		const second = await current();
		const later = new Date(now.getTime() + PHOTO_UNDO_LASTS + 1);
		await setPhoto(db, await newPerson(), file(3), later);
		expect(await db.$count(photo, eq(photo.personId, me))).toBe(1);
		expect(await putPhotoBack(db, me, first, later)).toBe(false);
		expect(await current()).toBe(second);
	});

	it('of someone else cannot be taken', async () => {
		const other = await newPerson();
		await setPhoto(db, other, file(1), now);
		const [theirs] = await db.select().from(photo).where(eq(photo.personId, other));
		expect(await putPhotoBack(db, me, theirs?.id ?? '', now)).toBe(false);
		expect(await current()).toBeNull();
	});
});
