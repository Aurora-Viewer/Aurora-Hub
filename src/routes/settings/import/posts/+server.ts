import { error, json } from '@sveltejs/kit';
import { HEAVIEST_PART, POSTS_IN_A_PART, readProject, type TakenBack } from '#lib/importing.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { bringPosts } from '#lib/server/import/bring.ts';
import { takeBack } from '#lib/server/import/take-back.ts';
import { readUpTo } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

// The page of the import sends its posts here, a part after the other, and takes them back here
// (docs/SPEC.md, section 12).

/** A maintenance can end while a page of the import is still there. */
const isOpen = () => error(409, 'The hub is open');

export const POST: RequestHandler = async (event) => {
	const founder = allowed(event, 'settings');
	const sent = await readUpTo(HEAVIEST_PART, event.request);
	if (!sent) error(413, 'Too heavy');
	let part: { project?: unknown; posts?: unknown } | null;
	try {
		part = JSON.parse(sent.toString('utf8')) as typeof part;
	} catch {
		error(400, 'Not JSON');
	}
	const [project, posts] = [readProject(part?.project), part?.posts];
	if (!project || !Array.isArray(posts) || posts.length > POSTS_IN_A_PART) error(400, 'Not a part');
	const arrived = await bringPosts(await database(), founder, { project, posts });
	return arrived ? json(arrived) : isOpen();
};

export const DELETE: RequestHandler = async (event) => {
	const founder = allowed(event, 'settings');
	const taken: TakenBack | undefined = await takeBack(await database(), founder);
	return taken ? json(taken) : isOpen();
};
