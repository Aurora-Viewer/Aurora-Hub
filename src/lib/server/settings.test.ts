import { beforeAll, beforeEach, expect, it } from 'vitest';
import { ROLES } from '../roles.ts';
import { readChoice, SETTING_NAMES, SETTINGS } from '../settings.ts';
import { readActivity } from './activity.ts';
import type { Database } from './db/index.ts';
import { change, person, setting } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import {
	isReadOnly,
	readMaintenance,
	readSettings,
	readStop,
	setSetting,
	startClosed
} from './settings.ts';

let db: Database;
let founder: { id: string };

beforeAll(async () => {
	db = await openForTests();
	const [made] = await db
		.insert(person)
		.values({ username: 'ada.stone', role: 'founder' })
		.returning({ id: person.id });
	if (made) founder = made;
}, 60_000);

beforeEach(async () => {
	await db.delete(change);
	await db.delete(setting);
});

const usual = {
	'read-only': 0,
	'hold-days': 7,
	'most-waiting': 3,
	'posts-an-hour': 10,
	'votes-ready': 10,
	'ai-dollars': 20,
	'crash-months': 6
};

it('is the usual value until a founder changes it', async () => {
	expect(await readSettings(db)).toEqual(usual);
	expect(await setSetting(db, founder, 'hold-days', 14)).toBe(7);
	expect(await setSetting(db, founder, 'hold-days', 30)).toBe(14);
	expect(await readSettings(db)).toEqual({ ...usual, 'hold-days': 30 });
});

it('tells the activity log what it was and what it is', async () => {
	await setSetting(db, founder, 'posts-an-hour', 20);
	// The same again changes nothing.
	await setSetting(db, founder, 'posts-an-hour', 20);
	const { rows } = await readActivity(db, 1);
	expect(rows).toMatchObject([
		{ who: 'ada.stone', deed: { is: 'setting', name: 'posts-an-hour', before: 10, after: 20 } }
	]);
	expect(await db.$count(change)).toBe(1);
});

it('starts closed on the real site, and stays as a founder left it', async () => {
	await startClosed(db);
	expect(await readMaintenance(db, undefined)).toEqual({ on: true, readOnly: true });
	expect(await setSetting(db, founder, 'read-only', 0)).toBe(1);
	// The hub starts again at each new version.
	await startClosed(db);
	expect(await readMaintenance(db, undefined)).toEqual({ on: false, readOnly: false });
});

it('lets residents and visitors only read, and nobody else', async () => {
	const residents = [undefined, { role: 'resident' as const }];
	const others = ROLES.filter((role) => role !== 'resident').map((role) => ({ role }));
	for (const who of [...residents, ...others]) {
		expect(await readMaintenance(db, who)).toEqual({ on: false, readOnly: false });
	}
	await setSetting(db, founder, 'read-only', 1);
	for (const who of residents) {
		expect(await readMaintenance(db, who)).toEqual({ on: true, readOnly: true });
	}
	for (const who of others) {
		expect(await readMaintenance(db, who)).toEqual({ on: true, readOnly: false });
		expect(await isReadOnly(db, who)).toBe(false);
	}
	const resident = { role: 'resident' as const, blocked: null };
	expect(await isReadOnly(db, resident)).toBe(true);
	expect(await readStop(db, resident)).toBe('read-only');
	await setSetting(db, founder, 'read-only', 0);
	expect(await isReadOnly(db, resident)).toBe(false);
	expect(await readStop(db, resident)).toBeUndefined();
});

it('never comes from something else in the table', async () => {
	await db.insert(setting).values([
		{ name: 'login-object-key', value: 'not for a page' },
		{ name: 'hold-days', value: '-4' }
	]);
	expect(await readSettings(db)).toEqual(usual);
});

it('has the usual value among its choices, and takes nothing else', () => {
	for (const name of SETTING_NAMES) {
		const { usual, choices } = SETTINGS[name];
		expect(choices).toContain(usual);
		expect(choices.toSorted((a, b) => a - b)).toEqual(choices);
		expect(readChoice(name, String(usual))).toBe(usual);
		for (const odd of ['', '-1', '4.5', '1e1', '999']) {
			expect(readChoice(name, odd)).toBeUndefined();
		}
	}
});
