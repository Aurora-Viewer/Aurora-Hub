import { error } from '@sveltejs/kit';
import { database } from '#lib/server/db/index.ts';
import { findPlace, listened, readConnection, readMeans } from '#lib/server/github/connection.ts';
import { hurry } from '#lib/server/github/watch.ts';
import { isFromGitHub } from '#lib/server/github/webhook.ts';
import { readUpTo } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

/** What the hub listens to is far smaller, even with the longest text GitHub takes. */
const LONGEST = 1024 * 1024;

// GitHub calls here when something moves in the project. What it says is only a nudge: the hub then
// asks GitHub itself, so that a call that comes late, or twice, changes nothing.
export const POST: RequestHandler = async ({ request }) => {
	const signature = request.headers.get('x-hub-signature-256');
	const means = signature?.startsWith('sha256=') ? await readMeans() : undefined;
	const db = await database();
	const connection = means && (await readConnection(db, means));
	if (!connection) error(401, 'Not signed');
	const body = await readUpTo(LONGEST, request);
	if (!body) error(413, 'Too large');
	if (!isFromGitHub(connection.keys.webhookSecret, body, signature)) error(401, 'Not signed');

	const what = request.headers.get('x-github-event') ?? '';
	if (what === 'installation' || what === 'installation_repositories') {
		await listened(findPlace(db, connection, undefined));
	} else hurry(what !== 'check_suite');
	return new Response(null, { status: 204 });
};
