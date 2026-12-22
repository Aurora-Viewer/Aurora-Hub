import { describe, expect, it } from 'vitest';
import { MOST_ROWS, readSearch, ROWS_PER_PAGE, writeSearch } from './board.ts';

const read = (address: string) => readSearch(new URLSearchParams(address));

describe('a list’s address', () => {
	it('gives the popular posts when it says nothing', () => {
		expect(read('')).toEqual({ text: '', sort: 'popular', rows: ROWS_PER_PAGE });
	});

	it('reads the search, the sort and the number of rows', () => {
		expect(read('q=+grey+screen+&sort=new&rows=40')).toEqual({
			text: 'grey screen',
			sort: 'new',
			rows: 40
		});
	});

	it.each(['rows=-5', 'rows=1', 'rows=2.5', 'rows=many', 'rows='])(
		'falls back to one page for %s',
		(address) => {
			expect(read(address).rows).toBe(ROWS_PER_PAGE);
		}
	);

	it('never asks the database for more than the longest list', () => {
		expect(read('rows=99999999').rows).toBe(MOST_ROWS);
	});

	it('ignores a sort it does not know', () => {
		expect(read('sort=drop table').sort).toBe('popular');
	});

	it('comes back the same after a round trip', () => {
		const search = { text: 'été & 日本語 100%', sort: 'fixed', rows: 60 } as const;
		expect(read(writeSearch(search))).toEqual(search);
	});

	it('leaves out what is already the default', () => {
		expect(writeSearch({ text: '', sort: 'popular', rows: ROWS_PER_PAGE })).toBe('');
	});
});
