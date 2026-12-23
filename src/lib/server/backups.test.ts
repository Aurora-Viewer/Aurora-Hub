import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readBackups } from './backups.ts';

const NOW = new Date('2026-12-23T12:00:00Z');
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

let folder: string;
beforeEach(async () => {
	folder = await mkdtemp(join(tmpdir(), 'backups-'));
});
afterEach(() => rm(folder, { recursive: true }));

async function mark(name: 'here' | 'away', hours: number) {
	const file = join(folder, name);
	await writeFile(file, '');
	await utimes(file, ago(hours), ago(hours));
}

it('says nothing when it does not know where to look', async () => {
	expect(await readBackups('', NOW)).toBeUndefined();
});

it('waits for the first one, then for the first that leaves the server', async () => {
	expect(await readBackups(folder, NOW)).toEqual({ is: 'none' });
	expect(await readBackups(join(folder, 'nowhere'), NOW)).toEqual({ is: 'none' });
	await mark('here', 8);
	expect(await readBackups(folder, NOW)).toEqual({ is: 'here-only', last: ago(8) });
});

it('is safe with one of these nights in both places, even when one night was missed', async () => {
	await mark('here', 8);
	await mark('away', 32);
	expect(await readBackups(folder, NOW)).toEqual({ is: 'safe', last: ago(32) });
});

it('tells which of the two stopped', async () => {
	await mark('here', 8);
	await mark('away', 80);
	expect(await readBackups(folder, NOW)).toEqual({ is: 'stuck', last: ago(80) });

	await mark('here', 81);
	expect(await readBackups(folder, NOW)).toEqual({ is: 'stopped', last: ago(81) });
});
