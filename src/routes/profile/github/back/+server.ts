import { error, redirect } from '@sveltejs/kit';
import { backFromLinking } from '#lib/address.ts';
import type { LinkingCame } from '#lib/github.ts';
import { database } from '#lib/server/db/index.ts';
import { linkAccount, linkings } from '#lib/server/github/account.ts';
import { listened, readConnection, readMeans } from '#lib/server/github/connection.ts';
import { linkingOf } from '#lib/server/github/state.ts';
import { signedIn } from '#lib/server/guard.ts';
import { canHold } from '#lib/work.ts';
import type { RequestHandler } from './$types';

// GitHub sends them back here with a word that says which account is theirs.
export const GET: RequestHandler = async (event) => {
	const { id, role } = signedIn(event);
	if (!canHold(role)) error(403, 'Not one of your rights');
	const read = (name: string) => event.url.searchParams.get(name);
	// They said no there: nothing happened.
	if (read('error') === 'access_denied') redirect(303, backFromLinking());
	const { state, verifier } = linkingOf(event);
	const code = read('code');
	let came: LinkingCame = 'failed';
	if (code && read('state') === state && !linkings.take(id)) {
		const [db, means] = await Promise.all([database(), readMeans()]);
		const connection = means && (await readConnection(db, means));
		try {
			if (connection) {
				const linking = linkAccount(db, means, connection.keys, id, { code, verifier });
				came = await listened(linking);
			}
		} catch (problem) {
			console.error('Linking a GitHub account:', problem);
		}
	}
	redirect(303, backFromLinking(came));
};
