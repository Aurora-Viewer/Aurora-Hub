import { and, eq, lt, ne, sql } from 'drizzle-orm';
import sharp from 'sharp';
import type { Database } from './db/index.ts';
import { person, photo } from './db/schema.ts';
import { inLine, MOST_PIXELS } from './pictures.ts';

// The photo of a person. Like any picture, the hub makes it again and never keeps the file it
// receives: src/lib/server/pictures.ts.

/** In pixels: twice the size of the largest place it shows. */
const SIDE = 256;
/** How long the one before can come back. Then it is erased. */
export const PHOTO_UNDO_LASTS = 60 * 60 * 1000;

/** A square, around what stands out in the picture. Nothing when it is not a picture. */
export function makePhoto(file: Uint8Array): Promise<Uint8Array | undefined> {
	return inLine(() =>
		sharp(file, { limitInputPixels: MOST_PIXELS })
			.autoOrient()
			.resize({ width: SIDE, height: SIDE, fit: 'cover', position: sharp.strategy.attention })
			.webp({ quality: 84 })
			.toBuffer()
	);
}

/** Puts a photo, or takes it away. Gives the one before, for Undo. */
export async function setPhoto(
	db: Database,
	personId: string,
	file: Uint8Array | null,
	now = new Date()
): Promise<string | null> {
	return db.transaction(async (step) => {
		const [me] = await step
			.select({ photo: person.photoId })
			.from(person)
			.where(eq(person.id, personId))
			.for('update');
		await eraseUnusedPhotos(step, now);
		const [added] = file
			? await step.insert(photo).values({ personId, file }).returning({ id: photo.id })
			: [];
		await use(step, personId, added?.id ?? null, now);
		return me?.photo ?? null;
	});
}

/** Nobody can put them back any more. */
export async function eraseUnusedPhotos(db: Database, now: Date): Promise<void> {
	await db.delete(photo).where(lt(photo.unusedSince, new Date(now.getTime() - PHOTO_UNDO_LASTS)));
}

/** Undo: the photo they had, or none. False when that one is erased. */
export async function putPhotoBack(
	db: Database,
	personId: string,
	before: string | null,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		if (before) {
			const theirs = and(eq(photo.id, before), eq(photo.personId, personId));
			if ((await step.$count(photo, theirs)) === 0) return false;
		}
		await use(step, personId, before, now);
		return true;
	});
}

/** This one is theirs from now on, and the others are not used any more. */
async function use(step: Database, personId: string, id: string | null, now: Date) {
	await step.update(person).set({ photoId: id }).where(eq(person.id, personId));
	await step
		.update(photo)
		.set({ unusedSince: sql`coalesce(${photo.unusedSince}, ${now.toISOString()}::timestamptz)` })
		.where(and(eq(photo.personId, personId), id ? ne(photo.id, id) : undefined));
	if (id) await step.update(photo).set({ unusedSince: null }).where(eq(photo.id, id));
}

/** The photo with this address, as long as it is someone's. */
export async function readPhoto(db: Database, id: string): Promise<Uint8Array | undefined> {
	const [found] = await db
		.select({ file: photo.file })
		.from(photo)
		.innerJoin(person, eq(person.photoId, photo.id))
		.where(eq(photo.id, id));
	return found?.file;
}
