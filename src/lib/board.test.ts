import { describe, expect, it } from 'vitest';
import {
	COMMENTS_SHOWN,
	MOST_COMMENTS,
	MOST_ROWS,
	readCommentsShown,
	readSearch,
	readTyped,
	ROWS_PER_PAGE,
	writeSearch
} from './board.ts';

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

	it('drops the characters nobody types, which the database refuses', () => {
		expect(read('q=%00grey%00+screen%07').text).toBe('grey screen');
		expect(read('q=%00').text).toBe('');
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

describe('the text someone typed', () => {
	it('keeps its lines, whatever the system calls the end of one', () => {
		expect(readTyped('  one\r\ntwo\rthree\n\n\tfour ')).toBe('one\ntwo\nthree\n\n\tfour');
	});
});

describe('the comments an address asks for', () => {
	const shown = (address: string) => readCommentsShown(new URLSearchParams(address));

	it('are the newest ones, or more, never without end', () => {
		expect(shown('')).toBe(COMMENTS_SHOWN);
		expect(shown('comments=60')).toBe(60);
		expect(shown('comments=99999999')).toBe(MOST_COMMENTS);
		expect(shown('comments=-1')).toBe(COMMENTS_SHOWN);
	});
});
