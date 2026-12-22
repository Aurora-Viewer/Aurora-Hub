import { fail, redirect } from '@sveltejs/kit';
import { readNumbers } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { readReply, readSavedReplies, removeReply, saveReply } from '#lib/server/saved-replies.ts';
import type { Actions, PageServerLoad } from './$types';

// The answers the team has ready (docs/SPEC.md, section 9). The one that is changed, or a new one,
// is in the address. The "@" of the page leaves out the list of requests around it.

export const load: PageServerLoad = async (event) => {
	allowed(event, 'requests');
	const edit = event.url.searchParams.get('edit') ?? '';
	const replies = await readSavedReplies(await database());
	const [id] = readNumbers(edit);
	const changed = replies.find((one) => one.id === id);
	return { replies, edit: edit === 'new' ? ('new' as const) : changed?.id };
};

export const actions: Actions = {
	save: async (event) => {
		allowed(event, 'requests');
		const form = await event.request.formData();
		const sent = { name: typed(form, 'name'), text: typed(form, 'text') };
		const [id] = readNumbers(typed(form, 'id'));
		const reply = readReply(sent.name, sent.text);
		if ('why' in reply) return fail(400, { sent, why: reply.why });
		if (!(await saveReply(await database(), reply, id))) {
			return fail(404, { sent, why: 'gone' as const });
		}
		redirect(303, event.url.pathname);
	},

	remove: async (event) => {
		allowed(event, 'requests');
		const [id = 0] = readNumbers(typed(await event.request.formData(), 'id'));
		const removed = await removeReply(await database(), id);
		return removed ? { removed } : fail(404, { why: 'gone' as const });
	},

	/** Adds again the one that was just removed. */
	undo: async (event) => {
		allowed(event, 'requests');
		const form = await event.request.formData();
		const reply = readReply(typed(form, 'name'), typed(form, 'text'));
		if ('why' in reply) return fail(400, { why: reply.why });
		await saveReply(await database(), reply);
		return { undone: true };
	}
};
