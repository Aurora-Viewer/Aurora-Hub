import { SITE } from '$app/env/private';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	locale: locals.locale,
	testSite: SITE === 'test',
	person: locals.person && { username: locals.person.username, role: locals.person.role }
});
