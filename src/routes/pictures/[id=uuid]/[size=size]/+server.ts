import { error } from '@sveltejs/kit';
import { can } from '#lib/roles.ts';
import { readBlogPicture } from '#lib/server/blog/site.ts';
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
	const ofBlog = seen ? undefined : await readBlogPicture(db, id, size, person);
	// Said in private, or in the team: the browser keeps nothing of it for whoever sits
	// there next.
	const own =
		seen || ofBlog || !person
			? undefined
			: ((await readRequestPicture(db, id, size, person)) ??
				(await readTaskPicture(db, id, size, person)) ??
				(await readFeedPicture(db, id, size, person)) ??
				(await readTestPicture(db, id, size, person)));
	const file = seen ?? ofBlog?.file ?? own;
	if (!file) error(404, 'No such picture');
	// On Aurora's site, as long as its post is: a browser asks again after a few minutes.
	const keep = ofBlog?.open ? 'public, max-age=300' : 'private, no-store';
	return new Response(file as Uint8Array<ArrayBuffer>, {
		headers: {
			'content-type': 'image/webp',
			'cache-control': seen ? 'private, max-age=31536000, immutable' : keep,
			// Opened alone in a tab, it is a picture and nothing else.
			'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
		}
	});
};
