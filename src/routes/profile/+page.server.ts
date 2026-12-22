import { readRowsShown } from '#lib/board.ts';
import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import { readTheirPosts } from '#lib/server/profile.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id } = signedIn(event);
	const rows = readRowsShown(event.url.searchParams);
	return { rows, ...(await readTheirPosts(await database(), id, rows)) };
};
