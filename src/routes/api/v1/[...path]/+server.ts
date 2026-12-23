import { json } from '@sveltejs/kit';
import { headersOf, open } from '#lib/server/api/door.ts';
import { Refused } from '#lib/server/api/refused.ts';
import { describe, findTool, gather } from '#lib/server/api/rest.ts';
import { use } from '#lib/server/api/use.ts';
import { readSmallJson } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

// The tools of the agents, each at its address: src/lib/server/api/rest.ts.
const answer: RequestHandler = async (event) => {
	const { request, params, url } = event;
	try {
		// The description is public: it says what there is, and nothing that is on the hub.
		if (!params.path && request.method === 'GET') return json(describe(url.origin));
		const desk = await open(event);
		const { one, words } = findTool(request.method, params.path);
		const body = request.method === 'GET' ? undefined : await readSmallJson(request);
		return json(await use(desk, one, gather(one, words, url.searchParams, body)));
	} catch (reason) {
		if (!(reason instanceof Refused)) throw reason;
		return json({ error: reason.message }, { status: reason.status, headers: headersOf(reason) });
	}
};

export const GET = answer;
export const POST = answer;
export const PATCH = answer;
