import { error, json } from '@sveltejs/kit';
import {
	ENTRIES_IN_A_PART,
	HEAVIEST_PART,
	readArchivedEntry,
	type EntryArrived
} from '#lib/importing.ts';
import { bringEntries } from '#lib/server/archive.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { readUpTo } from '#lib/server/size.ts';
import type { RequestHandler } from './$types';

// The page of the old task list sends its entries here, a part after the other (docs/SPEC.md, section
// 12). Residents see nothing of them: it needs no maintenance.

export const POST: RequestHandler = async (event) => {
	const founder = allowed(event, 'settings');
	const sent = await readUpTo(HEAVIEST_PART, event.request);
	if (!sent) error(413, 'Too heavy');
	let part: { entries?: unknown } | null;
	try {
		part = JSON.parse(sent.toString('utf8')) as typeof part;
	} catch {
		error(400, 'Not JSON');
	}
	const given = part?.entries;
	if (!Array.isArray(given) || given.length > ENTRIES_IN_A_PART) error(400, 'Not a part');
	const now = new Date();
	const read = given.map((one) => readArchivedEntry(one, now));
	const entries = read.flatMap((one) => ('read' in one ? [one.read] : []));
	const came = await bringEntries(await database(), founder, entries, now);
	// What became of each, in the order they were sent.
	const arrived = read.map((one): EntryArrived => {
		if ('refused' in one) return { is: 'refused', why: one.refused };
		return { is: came.shift() ?? 'same' };
	});
	return json(arrived);
};
