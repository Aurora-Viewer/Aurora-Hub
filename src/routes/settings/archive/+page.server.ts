import { allowed } from '#lib/server/guard.ts';
import type { PageServerLoad } from './$types';

// Where a founder brings the old task list (docs/SPEC.md, section 12).
export const load: PageServerLoad = (event) => {
	allowed(event, 'settings');
};
