import { redirect } from '@sveltejs/kit';
import { backFromLinking } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import { database } from '#lib/server/db/index.ts';
import { linkAt } from '#lib/server/github/account.ts';
import { leaveFor } from '#lib/server/github/app.ts';
import { readConnection, readMeans } from '#lib/server/github/connection.ts';
import { linkingOf } from '#lib/server/github/state.ts';
import { signedIn } from '#lib/server/guard.ts';
import type { RequestHandler } from './$types';

// "Link your GitHub account": off to GitHub, which asks and sends them back to back/+server.ts.
export const POST: RequestHandler = async (event) => {
	const { username } = signedIn(event);
	const from = typed(await event.request.formData(), 'from') === 'reviews' ? 'reviews' : 'settings';
	const [db, means] = await Promise.all([database(), readMeans()]);
	const connection = means && (await readConnection(db, means));
	if (!connection) redirect(303, backFromLinking('failed'));
	return leaveFor(linkAt(means, connection.keys, linkingOf(event, from), username));
};
