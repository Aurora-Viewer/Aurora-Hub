import { error, redirect } from '@sveltejs/kit';
import { postAddress } from '#lib/address.ts';
import { database } from '#lib/server/db/index.ts';
import { findBrought } from '#lib/server/import/from.ts';
import type { PageServerLoad } from './$types';

// The boards before the hub send here: /from/fider/1229 is where that post is now.

export const load: PageServerLoad = async ({ params }) => {
	const found = await findBrought(await database(), params.source, params.number);
	if (!found) error(404, 'It did not come here');
	redirect(302, postAddress(found));
};
