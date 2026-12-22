import { redirect } from '@sveltejs/kit';
import { backFromGitHub } from '#lib/address.ts';
import type { GitHubCame } from '#lib/github.ts';
import { database } from '#lib/server/db/index.ts';
import { findPlace, listened, readConnection, readMeans } from '#lib/server/github/connection.ts';
import { allowed } from '#lib/server/guard.ts';
import type { RequestHandler } from './$types';

// GitHub sends the founder back here once they chose the project. What the address says is not
// trusted: the hub asks GitHub which one it is.
export const GET: RequestHandler = async (event) => {
	const founder = allowed(event, 'settings');
	const [db, means] = await Promise.all([database(), readMeans()]);
	const connection = means && (await readConnection(db, means));
	let came: GitHubCame = 'failed';
	try {
		const found = connection && (await listened(findPlace(db, connection, founder)));
		if (found) came = found === 'several' ? 'several' : 'connected';
	} catch (problem) {
		console.error('Finding the project on GitHub:', problem);
	}
	redirect(303, backFromGitHub(came));
};
