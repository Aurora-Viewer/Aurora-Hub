import { readSitePosts, tagOf } from '#lib/server/blog/site.ts';
import { database } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

// The published posts, for Aurora's site and for anyone: docs/SPEC.md, section 7.9, says what is in it.
export const GET: RequestHandler = async ({ url }) => {
	const text = JSON.stringify(await readSitePosts(await database(), url.origin));
	return new Response(text, {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'cache-control': 'public, max-age=60',
			etag: tagOf(text),
			'access-control-allow-origin': '*'
		}
	});
};
