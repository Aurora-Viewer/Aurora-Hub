import { fail } from '@sveltejs/kit';
import { typed } from '#lib/form.ts';
import { GITHUB_CAME } from '#lib/github.ts';
import { loadMessages } from '#lib/i18n/index.ts';
import { database } from '#lib/server/db/index.ts';
import { disconnect, readMeans, readState } from '#lib/server/github/connection.ts';
import { wordOf } from '#lib/server/github/state.ts';
import { allowed } from '#lib/server/guard.ts';
import { readAvatarKey } from '#lib/server/members.ts';
import { readSettings, setSetting } from '#lib/server/settings.ts';
import { secondLife } from '#lib/server/sign-in/in-world.ts';
import { ObjectAway } from '#lib/server/sign-in/relay.ts';
import { readChoice, SETTING_NAMES, type HubAnswer } from '#lib/settings.ts';
import type { Actions, PageServerLoad } from './$types';

// The settings of the hub (docs/SPEC.md, section 7.11): for the founders.

const say = (answer: HubAnswer): HubAnswer => answer;
const refuse = (status: number, answer: HubAnswer) => fail(status, answer);

export const load: PageServerLoad = async (event) => {
	allowed(event, 'settings');
	const [db, world, means] = await Promise.all([database(), secondLife(), readMeans()]);
	const [values, github] = await Promise.all([
		readSettings(db),
		readState(db, means, wordOf(event))
	]);
	const came = GITHUB_CAME.find((one) => one === event.url.searchParams.get('github'));
	return { values, object: world.presence(), github, came, now: new Date() };
};

export const actions: Actions = {
	set: async (event) => {
		const founder = allowed(event, 'settings');
		const form = await event.request.formData();
		const name = SETTING_NAMES.find((one) => one === typed(form, 'name'));
		const after = name && readChoice(name, typed(form, 'value'));
		if (!name || after === undefined) return refuse(400, { why: 'failed' });
		const before = await setSetting(await database(), founder, name, after);
		return say({ saved: { name, before, after }, undone: typed(form, 'undo') === 'yes' });
	},

	test: async (event) => {
		const { id } = allowed(event, 'settings');
		const [key, world, { settings }] = await Promise.all([
			database().then((db) => readAvatarKey(db, id)),
			secondLife(),
			loadMessages(event.locals.locale)
		]);
		if (!key) return refuse(409, { why: 'failed' });
		try {
			await world.tell(key, settings.object.message);
		} catch (reason) {
			if (reason instanceof ObjectAway) return refuse(503, { test: 'silent' });
			throw reason;
		}
		return say({ test: 'sent' });
	},

	/** Asked once: the team has to go to GitHub again to connect it. */
	disconnect: async (event) => {
		const founder = allowed(event, 'settings');
		const form = await event.request.formData();
		if (typed(form, 'sure') !== 'yes') return say({ ask: 'disconnect' });
		await disconnect(await database(), founder);
		return say({ github: 'disconnected' });
	}
};
