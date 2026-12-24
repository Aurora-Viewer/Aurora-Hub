import { redirect } from '@sveltejs/kit';
import { backFromLinking, backToReviews } from '#lib/address.ts';
import type { LinkingCame } from '#lib/github.ts';
import { can } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { linkAccount, linkings } from '#lib/server/github/account.ts';
import { listened, readConnection, readMeans } from '#lib/server/github/connection.ts';
import { LINKS_FROM, linkingOf } from '#lib/server/github/state.ts';
import { hurry } from '#lib/server/github/watch.ts';
import { signedIn } from '#lib/server/guard.ts';
import { canHold } from '#lib/work.ts';
import type { RequestHandler } from './$types';

// GitHub sends them back here with a word that says which account is theirs.
export const GET: RequestHandler = async (event) => {
	const person = signedIn(event);
	const read = (name: string) => event.url.searchParams.get(name);
	const from = LINKS_FROM.find((page) => linkingOf(event, page).state === read('state'));
	const back = from === 'reviews' ? backToReviews : backFromLinking;
	// They said no there: nothing happened.
	if (read('error') === 'access_denied') redirect(303, back());
	const code = read('code');
	let came: LinkingCame = 'failed';
	if (code && from && !linkings.take(person.id)) {
		const [db, means] = await Promise.all([database(), readMeans()]);
		const connection = means && (await readConnection(db, means));
		try {
			if (connection) {
				const { verifier } = linkingOf(event, from);
				const reviews = can(person, 'answer-reviews');
				const linked = { code, verifier, reviews };
				came = await listened(linkAccount(db, means, connection.keys, person.id, linked));
			}
		} catch (problem) {
			console.error('Linking a GitHub account:', problem);
		}
	}
	// Their pull requests are there when they look, and what GitHub says they work on.
	if (came === 'linked') hurry(true, canHold(person.role));
	redirect(303, back(came));
};
