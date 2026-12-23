import { json } from '@sveltejs/kit';
import { saysEnough } from '#lib/ai.ts';
import { KINDS, LONGEST_TITLE } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import { readAiMeans } from '#lib/server/ai/connection.ts';
import { findSame } from '#lib/server/ai/same.ts';
import { database } from '#lib/server/db/index.ts';
import { onlyReads } from '#lib/server/settings.ts';
import type { RequestHandler } from './$types';

// The first step of a post asks this while the person thinks: does another post say the same thing in
// other words? The answer is kept, and the page then reads itself again.

const PATIENCE = 25_000;

export const POST: RequestHandler = async ({ locals: { person, locale }, request }) => {
	const none = json({ more: false });
	if (!person || (await onlyReads(await database(), person))) return none;
	const form = await request.formData();
	const kind = KINDS.find((one) => one === typed(form, 'kind'));
	const title = typed(form, 'title').slice(0, LONGEST_TITLE);
	if (!kind || !saysEnough(title)) return none;
	const found = await findSame(
		await database(),
		await readAiMeans(),
		person.id,
		{ kind, title, locale },
		PATIENCE
	);
	return json({ more: !!found?.length });
};
