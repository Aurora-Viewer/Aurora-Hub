import type { RequestEvent } from '@sveltejs/kit';
import { database } from '../db/index.ts';
import { Refused } from './refused.ts';
import { readAgent } from './tokens.ts';
import type { Desk } from './tool.ts';

/**
 * Who is at the door of the API. Only a token opens it: the cookie of a browser does nothing here, so no
 * other site can use someone's session.
 */
export async function open({ request, url }: RequestEvent): Promise<Desk> {
	const origin = request.headers.get('origin');
	if (origin !== null && origin !== url.origin) {
		throw new Refused(403, 'Not from the page of another site.');
	}
	const token = /^Bearer ([\w-]{20,200})$/i.exec(request.headers.get('authorization') ?? '')?.[1];
	const [db, now] = [await database(), new Date()];
	const agent = token && (await readAgent(db, token, now));
	if (!agent) {
		throw new Refused(
			401,
			`This token does not work: it is missing, it ended, or its owner stopped it. A new one is made on ${url.origin}/agents.`
		);
	}
	return { db, agent, site: url.origin, now };
}

/** What a refusal says in the headers. */
export function headersOf({ status, seconds }: Refused): Record<string, string> {
	return {
		...(status === 401 && { 'www-authenticate': 'Bearer realm="Aurora Hub"' }),
		...(seconds !== undefined && { 'retry-after': String(seconds) })
	};
}
