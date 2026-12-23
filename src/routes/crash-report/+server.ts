import { error, json } from '@sveltejs/kit';
import {
	fromEverybody,
	fromOne,
	LARGEST_REPORT,
	receiveCrash
} from '#lib/server/crashes/arrive.ts';
import { readReport } from '#lib/server/crashes/report.ts';
import { database } from '#lib/server/db/index.ts';
import { readUpTo } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

// The viewer sends a crash report here, as the text it is (docs/SPEC.md, section 7.7). Nobody signs in
// for it, no cookie is read, and the address it comes from is only counted, never written down.

/** What the text is. The same words as text/plain would be refused: a web page can send that. */
const MARKDOWN = /^text\/markdown\s*(;|$)/i;

const wait = ({ minutes }: { minutes: number }) =>
	new Response('Too many', { status: 429, headers: { 'retry-after': String(minutes * 60) } });

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	if (!MARKDOWN.test(request.headers.get('content-type') ?? '')) error(415, 'Not Markdown');
	// On a PC, everything comes from one address.
	const limited = !import.meta.env.DEV;
	const tooMany = limited && fromOne.take(getClientAddress());
	if (tooMany) return wait(tooMany);
	// Larger ones do not come here (src/hooks.server.ts), but from someone who is signed in.
	const body = await readUpTo(LARGEST_REPORT, request);
	if (!body) error(413, 'Too large');
	const report = readReport(body.toString('utf8'));
	if (!report) error(400, 'Not a crash report');
	const full = limited && fromEverybody.take('');
	if (full) return wait(full);
	const { number } = await receiveCrash(await database(), report);
	return json({ received: number });
};
