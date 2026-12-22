import { error } from '@sveltejs/kit';
import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import { HourlyLimit } from '#lib/server/limit.ts';
import { collectData } from '#lib/server/profile.ts';
import type { RequestHandler } from './$types';

const asked = new HourlyLimit(10);

/** Everything the hub has about the person who asks, in one file. */
export const GET: RequestHandler = async (event) => {
	const { id } = signedIn(event);
	if (asked.take(id)) error(429, 'Too many in a short time');
	const data = await collectData(await database(), id, event.url.origin);
	return new Response(JSON.stringify(data, null, '\t'), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'content-disposition': 'attachment; filename="aurora-hub.json"',
			'cache-control': 'no-store'
		}
	});
};
