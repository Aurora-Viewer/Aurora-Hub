import { version } from '$app/env';
import { json } from '@sveltejs/kit';
import { headersOf, open } from '#lib/server/api/door.ts';
import { answer } from '#lib/server/api/mcp.ts';
import { Refused } from '#lib/server/api/refused.ts';
import { readSmallJson } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

// Where agents talk to the hub: src/lib/server/api/mcp.ts. The hub never writes to them first, so
// there is nothing to listen to with GET, and no session to end with DELETE.
export const POST: RequestHandler = async (event) => {
	try {
		const desk = await open(event);
		const sent = await readSmallJson(event.request);
		const { status, body } = await answer(desk, version, event.request.headers, sent);
		return body ? json(body, { status }) : new Response(null, { status });
	} catch (reason) {
		if (!(reason instanceof Refused)) throw reason;
		return json({ error: reason.message }, { status: reason.status, headers: headersOf(reason) });
	}
};
