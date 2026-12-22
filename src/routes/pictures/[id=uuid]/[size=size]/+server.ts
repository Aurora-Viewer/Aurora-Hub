import { error } from '@sveltejs/kit';
import { can } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { readPicture } from '#lib/server/pictures.ts';
import type { RequestHandler } from './$types';

// A picture never changes: another one has another address.
export const GET: RequestHandler = async ({ locals: { person }, params }) => {
	const moderates = can(person?.role, 'moderation');
	const file = await readPicture(await database(), params.id, params.size, person?.id, moderates);
	if (!file) error(404, 'No such picture');
	return new Response(file as Uint8Array<ArrayBuffer>, {
		headers: {
			'content-type': 'image/webp',
			'cache-control': 'private, max-age=31536000, immutable',
			// Opened alone in a tab, it is a picture and nothing else.
			'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
		}
	});
};
