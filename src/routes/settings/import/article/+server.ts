import { error, json } from '@sveltejs/kit';
import { HEAVIEST_PART } from '#lib/importing.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { bringArticle } from '#lib/server/import/articles.ts';
import { readUpTo } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

// One article of the import, for the blog.

export const POST: RequestHandler = async (event) => {
	const founder = allowed(event, 'settings');
	const sent = await readUpTo(HEAVIEST_PART, event.request);
	if (!sent) error(413, 'Too heavy');
	let given: unknown;
	try {
		given = JSON.parse(sent.toString('utf8'));
	} catch {
		error(400, 'Not JSON');
	}
	const arrived = await bringArticle(await database(), founder, given);
	return arrived ? json(arrived) : error(409, 'The hub is open');
};
