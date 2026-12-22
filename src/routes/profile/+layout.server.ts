import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import { readMine } from '#lib/server/profile.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async (event) => {
	const { id } = signedIn(event);
	return { mine: await readMine(await database(), id) };
};
