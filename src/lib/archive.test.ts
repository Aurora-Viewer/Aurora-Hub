import { describe, expect, it } from 'vitest';
import {
	callEntry,
	readArchiveOnly,
	readArchiveSearch,
	readEntryNumber,
	writeArchiveSearch
} from './archive.ts';

describe('the number of an entry', () => {
	it.each([
		['AV-90001', 90_001],
		['av-90001', 90_001],
		['#90001', 90_001],
		[' 90001 ', 90_001],
		['AV-0', undefined],
		['AV-9999999999', undefined],
		['lantern 3', undefined],
		['', undefined]
	])('is read in %j', (text, number) => {
		expect(readEntryNumber(text)).toBe(number);
	});

	it('is said as it was there', () => {
		expect(callEntry(90_001)).toBe('AV-90001');
	});
});

describe('the address of the archive', () => {
	const read = (text: string) => readArchiveSearch(new URLSearchParams(text));

	it('keeps what it says, and drops the rest', () => {
		expect(read('q=lantern&only=label:render')).toEqual({
			text: 'lantern',
			only: 'label:render',
			rows: 20
		});
		expect(read('only=column:done').only).toBe('');
		expect(read('only=who:me').only).toBe('');
		expect(read('only=label:').only).toBe('');
		// The database takes no such sign.
		expect(read('only=label:%00x').only).toBe('label:x');
		expect(read('only=label:%00').only).toBe('');
		expect(read(`q=${'a'.repeat(500)}`).text.length).toBeLessThan(500);
	});

	it('means a column, a label or an epic', () => {
		expect(readArchiveOnly('column:check')).toEqual({ column: 'check' });
		expect(readArchiveOnly('label:render')).toEqual({ label: 'render' });
		expect(readArchiveOnly('epic:1.0 Chat: two')).toEqual({ epic: '1.0 Chat: two' });
		expect(readArchiveOnly('')).toBeUndefined();
	});

	it('is as short as it can be', () => {
		expect(writeArchiveSearch({ text: '', only: 'column:check', rows: 20 })).toBe(
			'only=column%3Acheck'
		);
		expect(writeArchiveSearch({ text: 'oil', rows: 40 })).toBe('q=oil&rows=40');
		expect(writeArchiveSearch({})).toBe('');
	});
});
