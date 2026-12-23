import { fail } from '@sveltejs/kit';
import { LONGEST_TOKEN_NAME, TOKEN_LASTS, USUAL_LASTS, type TokenAnswer } from '#lib/agents.ts';
import { readTyped } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import { can } from '#lib/roles.ts';
import { makeToken, readTokens, startTokenAgain, stopToken } from '#lib/server/api/tokens.ts';
import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad } from './$types';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const did = (answer: TokenAnswer): TokenAnswer => answer;
const refuse = (status: number, answer: TokenAnswer) => fail(status, answer);

export const load: PageServerLoad = async (event) => {
	const me = signedIn(event);
	const now = new Date();
	return {
		tokens: await readTokens(await database(), me.id, now),
		mayWrite: can(me, 'write-api'),
		site: event.url.origin,
		now
	};
};

export const actions: Actions = {
	make: async (event) => {
		const me = signedIn(event);
		const form = await event.request.formData();
		const name = readTyped(typed(form, 'name')).slice(0, LONGEST_TOKEN_NAME).trim();
		if (!name) return refuse(400, { why: 'name' });
		const days = TOKEN_LASTS.find((one) => String(one) === typed(form, 'days')) ?? USUAL_LASTS;
		const writes = typed(form, 'access') === 'write';
		const token = await makeToken(await database(), me, { name, days, writes });
		return token ? did({ did: 'made', token, name }) : refuse(409, { why: 'many' });
	},

	stop: async (event) => {
		const { id: me } = signedIn(event);
		const id = typed(await event.request.formData(), 'id');
		const name = UUID.test(id) ? await stopToken(await database(), me, id) : undefined;
		// Stopped from elsewhere a moment ago, or it ended: it is what they wanted.
		return name ? did({ did: 'stopped', id, name }) : undefined;
	},

	back: async (event) => {
		const { id: me } = signedIn(event);
		const id = typed(await event.request.formData(), 'id');
		const name = UUID.test(id) ? await startTokenAgain(await database(), me, id) : undefined;
		return name ? did({ did: 'back', name }) : refuse(409, { why: 'late' });
	}
};
