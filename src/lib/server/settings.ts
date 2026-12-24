import { inArray } from 'drizzle-orm';
import type { Role } from '../roles.ts';
import {
	readChoice,
	SETTING_NAMES,
	SETTINGS,
	type SettingName,
	type Settings,
	type Stopped
} from '../settings.ts';
import { keepChange } from './activity.ts';
import type { Database } from './db/index.ts';
import { setting } from './db/schema.ts';
import type { Person } from './sign-in/sessions.ts';

// The settings of the hub. The table has other things too, that no page shows: the key of the object
// in Second Life for example. So each one is asked for by its name.

/** Those of today: what a founder chose, or what they are until then. */
export async function readSettings(db: Database): Promise<Settings> {
	const found = await db
		.select({ name: setting.name, value: setting.value })
		.from(setting)
		.where(inArray(setting.name, SETTING_NAMES));
	const read = (name: SettingName) => {
		const value = found.find((row) => row.name === name)?.value;
		return (value === undefined ? undefined : readChoice(name, value)) ?? SETTINGS[name].usual;
	};
	return {
		'read-only': read('read-only'),
		'hold-days': read('hold-days'),
		'most-waiting': read('most-waiting'),
		'posts-an-hour': read('posts-an-hour'),
		'votes-ready': read('votes-ready'),
		'ai-dollars': read('ai-dollars'),
		'crash-months': read('crash-months')
	};
}

/** The real hub starts closed: residents only read until a founder opens it. Their choice then stays. */
export async function startClosed(db: Database): Promise<void> {
	await db.insert(setting).values({ name: 'read-only', value: '1' }).onConflictDoNothing();
}

/** While the hub is read-only, residents and visitors only read. The team and the testers go on. */
export async function readMaintenance(
	db: Database,
	person: { role: Role } | undefined
): Promise<{ on: boolean; readOnly: boolean }> {
	const on = (await readSettings(db))['read-only'] === 1;
	return { on, readOnly: on && (!person || person.role === 'resident') };
}

/** Whether a maintenance stops this person: all that a message to the team asks. */
export const isReadOnly = async (db: Database, person: { role: Role }): Promise<boolean> =>
	person.role === 'resident' && (await readMaintenance(db, person)).readOnly;

/** Why this person cannot write for now, if so: what each action of a resident asks first. */
export async function readStop(
	db: Database,
	person: Pick<Person, 'role' | 'blocked'>
): Promise<Stopped | undefined> {
	if (person.blocked) return 'blocked';
	return (await isReadOnly(db, person)) ? 'read-only' : undefined;
}

/** Gives a setting one of its choices, and gives what it was. */
export async function setSetting(
	db: Database,
	by: { id: string },
	name: SettingName,
	value: number,
	now = new Date()
): Promise<number> {
	return db.transaction(async (step) => {
		const before = (await readSettings(step))[name];
		if (before === value) return before;
		const next = { value: String(value), updatedAt: now };
		await step
			.insert(setting)
			.values({ name, ...next })
			.onConflictDoUpdate({ target: setting.name, set: next });
		const made = { what: 'setting', name, before: String(before), after: String(value) } as const;
		await keepChange(step, by, made, now);
		return before;
	});
}
