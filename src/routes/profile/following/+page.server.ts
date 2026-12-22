import { readNumbers } from '#lib/address.ts';
import { readRowsShown } from '#lib/board.ts';
import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import { readFollowed } from '#lib/server/profile.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id } = signedIn(event);
	const { searchParams } = event.url;
	const rows = readRowsShown(searchParams);
	const kept = readNumbers(searchParams.get('kept') ?? '');
	return { rows, kept, ...(await readFollowed(await database(), id, rows, kept)) };
};
