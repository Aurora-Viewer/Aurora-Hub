import { error } from '@sveltejs/kit';
import { can } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { readFeedPicture } from '#lib/server/feed.ts';
import { readPicture } from '#lib/server/pictures.ts';
import { readRequestPicture } from '#lib/server/requests.ts';
import { readTaskPicture } from '#lib/server/tasks.ts';
import { readTestPicture } from '#lib/server/tests.ts';
import type { RequestHandler } from './$types';

// A picture never changes: another one has another address.
export const GET: RequestHandler = async ({ locals: { person }, params }) => {
	const moderates = can(person, 'moderation');
	const db = await database();
	const { id, size } = params;
	const seen = await readPicture(db, id, size, person?.id, moderates);
	// Said in private, or in the team: the browser keeps nothing of it for whoever sits
	// there next.
	const own =
		seen || !person
			? undefined
			: ((await readRequestPicture(db, id, size, person)) ??
				(await readTaskPicture(db, id, size, person)) ??
				(await readFeedPicture(db, id, size, person)) ??
				(await readTestPicture(db, id, size, person)));
	const file = seen ?? own;
	if (!file) error(404, 'No such picture');
	return new Response(file as Uint8Array<ArrayBuffer>, {
		headers: {
			'content-type': 'image/webp',
			'cache-control': own ? 'private, no-store' : 'private, max-age=31536000, immutable',
			// Opened alone in a tab, it is a picture and nothing else.
			'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
		}
	});
};
