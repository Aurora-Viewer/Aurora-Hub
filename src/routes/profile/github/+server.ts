import { error, redirect } from '@sveltejs/kit';
import { backFromLinking } from '#lib/address.ts';
import { database } from '#lib/server/db/index.ts';
import { linkAt } from '#lib/server/github/account.ts';
import { leaveFor } from '#lib/server/github/app.ts';
import { readConnection, readMeans } from '#lib/server/github/connection.ts';
import { linkingOf } from '#lib/server/github/state.ts';
import { signedIn } from '#lib/server/guard.ts';
import { canHold } from '#lib/work.ts';
import type { RequestHandler } from './$types';

// "Link your GitHub account": off to GitHub, which asks and sends them back to back/+server.ts.
export const POST: RequestHandler = async (event) => {
	const { role, username } = signedIn(event);
	if (!canHold(role)) error(403, 'Not one of your rights');
	const [db, means] = await Promise.all([database(), readMeans()]);
	const connection = means && (await readConnection(db, means));
	if (!connection) redirect(303, backFromLinking('failed'));
	return leaveFor(linkAt(means, connection.keys, linkingOf(event), username));
};
