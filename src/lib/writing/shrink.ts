import { HEAVIEST_PICTURE, LARGEST_SIDE } from '../board.ts';

// Gets a picture ready before it is sent: a screenshot of a large screen takes a few seconds to
// send, and the hub makes it smaller anyway.

/** What a file field offers. The server reads each picture itself, whatever it is called. */
export const PICTURE_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/avif';
/** A picture lighter than this goes as it is. */
const LIGHT = 1_500_000;

/** The picture to send, or nothing when this browser cannot read it. */
export async function shrink(file: File): Promise<File | undefined> {
	const read = await createImageBitmap(file).catch(() => undefined);
	if (!read) return undefined;
	const scale = Math.min(1, LARGEST_SIDE / Math.max(read.width, read.height));
	if (scale === 1 && file.size <= LIGHT) return file;

	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(read.width * scale));
	canvas.height = Math.max(1, Math.round(read.height * scale));
	canvas.getContext('2d')?.drawImage(read, 0, 0, canvas.width, canvas.height);
	read.close();
	// A browser that cannot write WebP gives a PNG instead, heavier than what it was.
	for (const [type, quality] of [
		['image/webp', 0.92],
		['image/jpeg', 0.9],
		['image/jpeg', 0.7]
	] as const) {
		const made = await new Promise<Blob | null>((done) => {
			canvas.toBlob(done, type, quality);
		});
		if (made?.type === type && made.size <= HEAVIEST_PICTURE) {
			return new File([made], file.name, { type });
		}
	}
	return file.size <= HEAVIEST_PICTURE ? file : undefined;
}
