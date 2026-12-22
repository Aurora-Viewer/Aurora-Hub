import { fail } from '@sveltejs/kit';
import { typed } from '#lib/form.ts';
import { GITHUB_CAME } from '#lib/github.ts';
import { readFreezeUntil, releaseDays, writeFreeze } from '#lib/labels.ts';
import { loadMessages } from '#lib/i18n/index.ts';
import { database } from '#lib/server/db/index.ts';
import { disconnect, readMeans, readState } from '#lib/server/github/connection.ts';
import { wordOf } from '#lib/server/github/state.ts';
import { connectAi, disconnectAi, readAiMeans, readAiState } from '#lib/server/ai/connection.ts';
import { readFreeze, setFreeze } from '#lib/server/freeze.ts';
import { allowed } from '#lib/server/guard.ts';
import { allowLabel, readLabels } from '#lib/server/labels.ts';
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
	const [db, world, means, aiMeans] = await Promise.all([
		database(),
		secondLife(),
		readMeans(),
		readAiMeans()
	]);
	const now = new Date();
	const [values, freeze, labels, github, ai] = await Promise.all([
		readSettings(db),
		readFreeze(db, now),
		readLabels(db),
		readState(db, means, wordOf(event)),
		readAiState(db, aiMeans)
	]);
	const came = GITHUB_CAME.find((one) => one === event.url.searchParams.get('github'));
	return {
		values,
		freeze: { value: writeFreeze(freeze), days: releaseDays(now) },
		kinds: labels.filter(({ isKind }) => isKind),
		object: world.presence(),
		github,
		came,
		ai,
		// On a PC, any key opens the made-up AI.
		aiKey: import.meta.env.DEV ? 'sk-ant-made-up-key' : '',
		now
	};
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

	freeze: async (event) => {
		const founder = allowed(event, 'freeze');
		const form = await event.request.formData();
		const after = typed(form, 'value');
		const now = new Date();
		const until = readFreezeUntil(after, now);
		// One of the days of the menu, and nothing further away.
		const known = releaseDays(now).some((day) => day.getTime() === until?.until?.getTime());
		if (after !== 'off' && after !== 'on' && !known) return refuse(400, { why: 'failed' });
		const before = await setFreeze(await database(), founder, until, now);
		return say({ freeze: { before, after }, undone: typed(form, 'undo') === 'yes' });
	},

	allow: async (event) => {
		const founder = allowed(event, 'freeze');
		const form = await event.request.formData();
		const wanted = typed(form, 'put-on') !== '';
		const id = Number(typed(form, wanted ? 'put-on' : 'take-off'));
		const done = Number.isInteger(id) && (await allowLabel(await database(), founder, id, wanted));
		return done ? say({ allowed: id }) : refuse(400, { why: 'failed' });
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
		if (typed(form, 'sure') !== 'yes') return say({ ask: 'github' });
		await disconnect(await database(), founder);
		return say({ github: 'disconnected' });
	},

	/** The key is tried first: it costs nothing. */
	connectAi: async (event) => {
		const founder = allowed(event, 'settings');
		const typedKey = typed(await event.request.formData(), 'key').trim();
		const means = await readAiMeans();
		if (!means) return refuse(503, { ai: 'silent' });
		const ai = await connectAi(await database(), means, founder, typedKey);
		return ai === 'connected' ? say({ ai }) : refuse(400, { ai });
	},

	disconnectAi: async (event) => {
		const founder = allowed(event, 'settings');
		const form = await event.request.formData();
		if (typed(form, 'sure') !== 'yes') return say({ ask: 'ai' });
		await disconnectAi(await database(), founder);
		return say({ ai: 'disconnected' });
	}
};
