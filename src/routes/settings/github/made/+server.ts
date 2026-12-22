import { redirect } from '@sveltejs/kit';
import { backFromGitHub } from '#lib/address.ts';
import { database } from '#lib/server/db/index.ts';
import { keepApp, listened, readMeans } from '#lib/server/github/connection.ts';
import { chooseProjectAt, leaveFor } from '#lib/server/github/app.ts';
import { wordOf } from '#lib/server/github/state.ts';
import { allowed } from '#lib/server/guard.ts';
import type { RequestHandler } from './$types';

// GitHub sends the founder back here once it made the app, and they go on to choose the project.
export const GET: RequestHandler = async (event) => {
	allowed(event, 'settings');
	const { searchParams } = event.url;
	const word = searchParams.get('code');
	const means = searchParams.get('state') === wordOf(event) ? await readMeans() : undefined;
	if (!means || !word) redirect(303, backFromGitHub('failed'));
	let next: string;
	try {
		const { slug } = await listened(keepApp(await database(), means, word));
		next = means.madeUp ? '/settings/github/chosen' : chooseProjectAt(slug);
	} catch (problem) {
		console.error('Making the app on GitHub:', problem);
		next = backFromGitHub('failed');
	}
	return leaveFor(next);
};
