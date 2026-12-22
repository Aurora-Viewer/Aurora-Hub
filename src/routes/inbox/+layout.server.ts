import { readInboxSearch } from '#lib/requests.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { readInbox } from '#lib/server/requests.ts';
import type { LayoutServerLoad } from './$types';

// The team's inbox (docs/SPEC.md, section 9). The list is there beside each request.

export const load: LayoutServerLoad = async (event) => {
	const { id } = allowed(event, 'requests');
	// Read again for each request that is opened: someone else may have answered meanwhile.
	void event.url.pathname;
	const now = new Date();
	const search = readInboxSearch(event.url.searchParams);
	return { search, ...(await readInbox(await database(), id, search, now)), now };
};
