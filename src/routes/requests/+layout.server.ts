import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import { readMyRequests } from '#lib/server/requests.ts';
import type { LayoutServerLoad } from './$types';

// What someone wrote to the team (docs/SPEC.md, section 9). The list is there beside each of them.

export const load: LayoutServerLoad = async (event) => {
	const { id } = signedIn(event);
	// Read again for each request that is opened: the team may have answered meanwhile.
	void event.url.pathname;
	const now = new Date();
	return { requests: await readMyRequests(await database(), id, now), now };
};
