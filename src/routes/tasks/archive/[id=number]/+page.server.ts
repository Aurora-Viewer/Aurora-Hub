import { readEntry, readTakenOut } from '#lib/server/archive.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { PageServerLoad } from './$types';

export { actions } from '../actions.ts';

// One that is done, or that never came, has a page too: a pull request of before can name it.
export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'tasks');
	const db = await database();
	const number = event.params.id;
	const [found, lately] = await Promise.all([readEntry(db, number), readTakenOut(db, person.id)]);
	return {
		number,
		found,
		canUndo: found.is === 'done' && lately.some((one) => one.number === number),
		now: new Date()
	};
};
