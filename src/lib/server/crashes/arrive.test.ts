import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../db/index.ts';
import { crash, crashCount, crashDecision, crashReport, person } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { setSetting } from '../settings.ts';
import { eraseOldReports, receiveCrash } from './arrive.ts';
import { decideCrash, readState } from './decide.ts';
import { EXAMPLE, mustRead, newReport, row } from './fixtures.ts';

let db: Database;
let ada: { id: string };
const NOW = new Date('2026-12-01T12:00:00Z');

beforeAll(async () => {
	db = await openForTests();
	const [made] = await db
		.insert(person)
		.values({ username: 'ada.stone', role: 'founder' })
		.returning({ id: person.id });
	if (made) ada = made;
}, 60_000);

beforeEach(async () => {
	await db.delete(crash);
});

const lost = (version: string, seconds = 60, ...rows: string[]) =>
	newReport(
		'GPU device lost',
		[],
		row('Session duration', `${String(seconds)} s`),
		...rows
	).replace('0.8.0', version);
const send = (text: string, now = NOW) => receiveCrash(db, mustRead(text), now);
const counts = async () => {
	const found = await db.select().from(crashCount);
	return Object.fromEntries(found.map(({ name, reports }) => [name, reports]));
};

describe('a report that arrives', () => {
	it('is kept with what can be counted, and nothing of who sent it', async () => {
		await send(EXAMPLE);
		expect(await db.select().from(crashReport)).toMatchObject([
			{
				version: '0.9.17',
				system: 'Windows 11 Pro (26200, x86_64)',
				card: 'AMD Radeon RX 7800 XT',
				family: 'AMD RX 7000',
				driver: '26.10.2',
				settings: ['shadows', 'contact-shadows', 'ao-gtao', 'aa-smaa', 'high preset']
			}
		]);
		expect(await counts()).toEqual({ '0.9.17': 1, AMD: 1, 'Windows 11': 1 });
	});

	it('counts once, however many times it is sent', async () => {
		const one = await send(EXAMPLE);
		const again = await Promise.all([
			send(EXAMPLE),
			send(`${EXAMPLE}\n\nMore words\n`),
			send(EXAMPLE.replaceAll('\n', '\r\n'))
		]);
		expect(again).toEqual([one, one, one]);
		expect(await db.$count(crashReport)).toBe(1);
		expect((await counts())['0.9.17']).toBe(1);
	});

	it('joins the others that are the same crash', async () => {
		const later = new Date('2026-12-02T12:00:00Z');
		const one = await send(lost('0.9.15'));
		const two = await send(lost('0.9.16+4.gabcdef1'), later);
		// One that comes late does not say that the last one is older.
		await send(lost('0.9.16+9.g1234567'), NOW);
		await send(newReport('Freeze', ['00 aurora_viewer+0x3005']));
		expect(two.crashId).toBe(one.crashId);
		expect(two.number).not.toBe(one.number);
		expect(await db.$count(crash)).toBe(2);
		expect(await counts()).toMatchObject({ '0.9.15': 1, '0.9.16+dev': 2 });
		const [group] = await db.select().from(crash).orderBy(crash.id);
		expect(group).toMatchObject({ kind: 'gpu-lost', firstAt: NOW, lastAt: later });
	});

	it('says when it does not know the card or the system', async () => {
		const bare = lost('0.9.16').replace(/\| (GPU|System) \| .*\n/g, '');
		await send(bare);
		expect(await db.select().from(crashReport)).toMatchObject([{ card: '', driver: null }]);
		expect(await db.select().from(crashCount)).toMatchObject([
			{ what: 'version' },
			{ what: 'vendor', name: 'unknown' },
			{ what: 'system', name: 'unknown' }
		]);
	});
});

describe('a crash that is fixed', () => {
	const fix = async () => {
		const { crashId } = await send(lost('0.9.15'));
		await decideCrash(db, ada, crashId, { what: 'fixed', text: '0.9.16' }, NOW);
		return crashId;
	};

	it('stays fixed while only older versions have it', async () => {
		const id = await fix();
		await send(lost('0.9.15', 61));
		await send(lost('0.9.16-beta.2'));
		expect(await readState(db, id)).toEqual({ is: 'fixed', version: '0.9.16' });
	});

	it.each(['0.9.16', '0.9.16+3.gabcdef1', '0.10.0'])('is open again with %s', async (version) => {
		const id = await fix();
		await send(lost(version));
		await send(lost(version, 61));
		const said = version.replace(/\+.*/, '+dev');
		expect(await readState(db, id)).toEqual({ is: 'back', version: said });
		// Said once, by nobody.
		expect(await db.$count(crashDecision)).toBe(2);
		await decideCrash(db, ada, id, { what: 'fixed', text: '0.11.0' }, NOW);
		await send(lost(version, 62));
		expect(await readState(db, id)).toEqual({ is: 'fixed', version: '0.11.0' });
	});
});

describe('an old report', () => {
	const months = (count: number) => {
		const then = new Date(NOW);
		then.setUTCMonth(then.getUTCMonth() + count);
		return then;
	};

	it('goes, and its counts stay', async () => {
		await send(lost('0.9.15'));
		await send(lost('0.9.16'), months(3));
		await eraseOldReports(db, months(5));
		expect(await db.$count(crashReport)).toBe(2);
		await eraseOldReports(db, new Date(months(6).getTime() + 1000));
		expect(await db.select().from(crashReport)).toMatchObject([{ version: '0.9.16' }]);
		expect(await counts()).toMatchObject({ '0.9.15': 1, '0.9.16': 1, NVIDIA: 2 });
	});

	it('goes when a founder says', async () => {
		await send(lost('0.9.15'));
		await setSetting(db, ada, 'crash-months', 1);
		await eraseOldReports(db, months(2));
		expect(await db.$count(crashReport)).toBe(0);
		await setSetting(db, ada, 'crash-months', 6);
	});
});
