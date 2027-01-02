import { readArchiveSearch } from '#lib/archive.ts';
import { MOST_ROWS } from '#lib/board.ts';
import { readArchive, readArchiveMenu, readTakenOut } from '#lib/server/archive.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { PageServerLoad } from './$types';

export { actions } from './actions.ts';

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'tasks');
	const search = readArchiveSearch(event.url.searchParams);
	const db = await database();
	const [{ rows, found, left, more }, menu, lately] = await Promise.all([
		readArchive(db, search),
		readArchiveMenu(db),
		readTakenOut(db, person.id)
	]);
	return {
		search,
		rows,
		found,
		left,
		more: more && search.rows < MOST_ROWS,
		menu,
		lately,
		now: new Date()
	};
};
