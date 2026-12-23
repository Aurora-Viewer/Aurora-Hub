import { describe, expect, it } from 'vitest';
import {
	chartVersions,
	compareVersions,
	countedVersion,
	readCrashPlace,
	writeCrashPlace
} from './crashes.ts';

describe('versions', () => {
	it('come one after the other', () => {
		const order = [
			'0.9.9',
			'0.9.16',
			'0.9.16+dev',
			'0.9.17-beta.2',
			'0.9.17-beta.10',
			'0.9.17',
			'0.10.0',
			'1.0.0'
		];
		expect(order.toReversed().toSorted(compareVersions)).toEqual(order);
		expect(compareVersions('0.9.17+3.gabcdef1', '0.9.17')).toBeGreaterThan(0);
		expect(compareVersions('0.9.17', '0.9.17')).toBe(0);
		// As someone of the team types it.
		expect(compareVersions('1.0.0', '1.0')).toBe(0);
	});

	it('count as one between two releases', () => {
		expect(countedVersion('0.9.16')).toBe('0.9.16');
		expect(countedVersion('0.9.16+7.gabcdef1')).toBe('0.9.16+dev');
		expect(countedVersion('0.9.17-beta.1')).toBe('0.9.17-beta.1');
	});

	it('of a chart are those with the most reports, the newest first', () => {
		const counts = [12, 40, 3, 50, 2, 60, 1].map((reports, turn) => ({
			name: `0.9.${String(turn + 5)}`,
			reports
		}));
		const names = chartVersions(counts).map(({ name }) => name);
		expect(names).toEqual(['0.9.10', '0.9.8', '0.9.7', '0.9.6', '0.9.5', 'others']);
		expect(chartVersions(counts).at(-1)?.reports).toBe(3);
		expect(chartVersions(counts.slice(1))).toHaveLength(6);
		expect(chartVersions([])).toEqual([]);
	});
});

describe('the address of the crashes', () => {
	it('has all that the page shows', () => {
		const place = {
			text: 'lost card',
			version: '0.9.16+dev',
			rows: 40,
			group: 12,
			ask: 'version'
		} as const;
		expect(readCrashPlace(new URLSearchParams(writeCrashPlace(place)))).toEqual(place);
		expect(writeCrashPlace(readCrashPlace(new URLSearchParams()))).toBe('');
	});

	it('leaves out what is odd in it', () => {
		const odd = new URLSearchParams('version=latest&group=-1&ask=title&rows=9999999');
		expect(readCrashPlace(odd)).toMatchObject({ version: '', group: undefined, ask: undefined });
	});
});
