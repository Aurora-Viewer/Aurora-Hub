import { error } from '@sveltejs/kit';
import { database } from '#lib/server/db/index.ts';
import { readPhoto } from '#lib/server/photos.ts';
import type { RequestHandler } from './$types';

// A photo never changes: another one has another address.
export const GET: RequestHandler = async ({ params }) => {
	const file = await readPhoto(await database(), params.id);
	if (!file) error(404, 'No such photo');
	return new Response(file as Uint8Array<ArrayBuffer>, {
		headers: {
			'content-type': 'image/webp',
			'cache-control': 'private, max-age=31536000, immutable',
			// Opened alone in a tab, it is a picture and nothing else.
			'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
		}
	});
};
