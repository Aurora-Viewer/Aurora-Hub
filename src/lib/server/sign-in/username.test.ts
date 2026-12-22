import { describe, expect, it } from 'vitest';
import { readCode, readUsername } from './username.ts';

describe('a username', () => {
	it.each([
		['nova.wren', 'nova.wren'],
		['  Nova   Wren ', 'nova.wren'],
		['Nova Resident', 'nova'],
		['nova.resident', 'nova'],
		['nova123', 'nova123'],
		['ｎｏｖａ．ｗｒｅｎ', 'nova.wren']
	])('%j is %s', (typed, username) => {
		expect(readUsername(typed)).toEqual({ username });
	});

	it.each(['nova@wren', 'nova wren moss', 'nøva', '"; drop', 'n'.repeat(32), '夜'])(
		'%j is not one',
		(typed) => {
			expect(readUsername(typed)).toEqual({ why: 'format' });
		}
	);

	it('is asked for when nothing was typed', () => {
		expect(readUsername('   ')).toEqual({ why: 'empty' });
	});
});

describe('a code', () => {
	it.each(['482913', '482 913', ' 482-913 ', '４８２９１３'])('%j is six digits', (typed) => {
		expect(readCode(typed)).toBe('482913');
	});

	it.each(['', '48291', '4829130', '48291a'])('%j is not', (typed) => {
		expect(readCode(typed)).toBeUndefined();
	});
});
