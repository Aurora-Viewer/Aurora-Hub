import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageServerLoad } from './$types';

// The home page opens on Problems, with Ideas beside it (docs/SPEC.md, 5.1).
export const load: PageServerLoad = () => {
	redirect(307, resolve('/[board=board]', { board: 'problems' }));
};
