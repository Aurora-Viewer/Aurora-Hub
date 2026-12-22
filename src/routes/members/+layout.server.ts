import { countRoles } from '#lib/server/members.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { LayoutServerLoad } from './$types';

// Members & roles (docs/SPEC.md, section 7.11): for the founders.

export const load: LayoutServerLoad = async (event) => {
	allowed(event, 'members');
	return { people: await countRoles(await database()) };
};
