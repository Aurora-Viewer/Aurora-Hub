import { fail, type RequestEvent } from '@sveltejs/kit';
import { readPostNumber } from '#lib/address.ts';
import type { ArchiveAnswer } from '#lib/archive.ts';
import { typed } from '#lib/form.ts';
import { putBack, takeOut } from '#lib/server/archive.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';

// The two things one can do with an entry of the archive, from the list and from its page.

const refuse = (answer: ArchiveAnswer) => fail(409, answer);

/** What an action is about. Nothing has the number 0. */
const readEntryOf = async (event: RequestEvent) =>
	readPostNumber(typed(await event.request.formData(), 'entry')) ?? 0;

export const actions = {
	/** "It's done". */
	done: async (event: RequestEvent) => {
		const person = allowed(event, 'tasks');
		const number = await readEntryOf(event);
		const went = await takeOut(await database(), person, number);
		if (went !== 'done') return refuse({ why: 'already' });
		return { did: 'out', number } satisfies ArchiveAnswer;
	},

	putBack: async (event: RequestEvent) => {
		const person = allowed(event, 'tasks');
		const number = await readEntryOf(event);
		if (!(await putBack(await database(), person, number))) return refuse({ why: 'late' });
		return { did: 'back', number } satisfies ArchiveAnswer;
	}
};
