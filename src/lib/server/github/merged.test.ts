import { randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../db/index.ts';
import { person } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { SiteAway, type Asked } from '../way-out.ts';
import { findPlace, keepApp, readConnection, type Means } from './connection.ts';
import { readMerged, readPullNumber } from './merged.ts';
import { pretendGitHub, pretendPull } from './pretend.ts';

describe('the number of a pull request', () => {
	const project = 'Aurora-Viewer/Made-Up';

	it.each(['41', ' #41 ', 'https://github.com/aurora-viewer/made-up/pull/41/files'])(
		'reads "%s"',
		(text) => {
			expect(readPullNumber(text, project)).toBe(41);
		}
	);

	it.each([
		'',
		'0',
		'a mini-map',
		'https://github.com/someone/else/pull/41',
		'https://github.com/Aurora-Viewer/Made-Up/issues/41'
	])('finds none in "%s"', (text) => {
		expect(readPullNumber(text, project)).toBeUndefined();
	});
});

describe('a merged pull request', () => {
	let db: Database;
	let away = false;
	const asked: Asked[] = [];
	const means: Means = {
		key: randomBytes(32),
		site: 'https://hub.example',
		isTest: true,
		out: (host, one) => {
			asked.push(one);
			if (away) return Promise.reject(new SiteAway('Nobody answers'));
			return pretendGitHub(host, one);
		}
	};
	const read = (text: string) => readMerged(db, means, text);

	beforeAll(async () => {
		vi.spyOn(console, 'log').mockImplementation(() => {});
		db = await openForTests();
		expect(await read('41')).toBe('away');
		await keepApp(db, means, 'word');
		const [founder] = await db
			.insert(person)
			.values({ username: 'founder.test', role: 'founder' })
			.returning({ id: person.id });
		await findPlace(db, (await readConnection(db, means))!, founder);
		asked.length = 0;
	}, 60_000);

	it('gives its title and how to test it, and writes nothing there', async () => {
		expect(await read('#41')).toEqual({
			number: 41,
			title: 'Keep the names of the mini-map apart',
			steps: [
				{
					text: 'Go to a busy place and open the mini-map (Ctrl+Shift+M).',
					expect: 'every name can be read.'
				},
				{
					text: 'Zoom in with the wheel, then out again.',
					expect: 'the names move apart, and none of them jumps.'
				},
				{
					text: 'Point at a dot.',
					expect: 'the name of that person shows, with how far away they are.'
				}
			],
			cut: false
		});
		for (const { path, body } of asked.filter(({ path }) => path === '/graphql')) {
			expect(`${path} ${body ?? ''}`).not.toContain('mutation');
		}
	});

	it('gives its title alone when there is nothing to test', async () => {
		expect(await read('42')).toMatchObject({
			title: 'Build the viewer with fewer steps',
			steps: []
		});
	});

	it('says when it is not there, not merged yet, or when GitHub is away', async () => {
		expect(await read('43')).toBe('none');
		expect(await read('hello')).toBe('none');
		const { number } = pretendPull(7);
		expect(await read(String(number))).toBe('open');
		away = true;
		expect(await read('41')).toBe('away');
		away = false;
	});
});
