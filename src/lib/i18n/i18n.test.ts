import { describe, expect, it } from 'vitest';
import { KINDS, STATUSES } from '../board.ts';
import { en } from './en.ts';
import { fr } from './fr.ts';
import { LOCALES, loadMessages, pickLocale } from './index.ts';

describe('the language of a visit', () => {
	it('is the one chosen in the menu, whatever the browser says', () => {
		expect(pickLocale('ja', 'fr-FR,fr;q=0.9')).toBe('ja');
	});

	it.each([
		['fr-CA,fr;q=0.9,en;q=0.8', 'fr'],
		['de-DE,de;q=0.9,ja;q=0.5,en;q=0.3', 'ja'],
		['en;q=0.2, fr;q=0.7', 'fr'],
		['fr;q=0, ja;q=0.1', 'ja'],
		['pt-BR', 'en'],
		['', 'en'],
		[null, 'en']
	])('follows the browser: %s gives %s', (header, locale) => {
		expect(pickLocale(undefined, header)).toBe(locale);
	});

	it('ignores a cookie someone changed by hand', () => {
		expect(pickLocale('../../etc', 'fr')).toBe('fr');
	});
});

describe('the texts', () => {
	it.each(LOCALES)('name every status of a problem and of an idea (%s)', async (locale) => {
		const messages = await loadMessages(locale);
		for (const kind of KINDS) {
			for (const status of STATUSES) {
				expect(messages.status(kind, status, null)).not.toBe('');
			}
			expect(messages.status(kind, 'released', '0.9.16')).toContain('0.9.16');
		}
	});

	it('count like each language does', () => {
		expect([0, 1, 2].map(en.post.comments)).toEqual(['0 comments', '1 comment', '2 comments']);
		expect([0, 1, 2].map(fr.post.comments)).toEqual([
			'0 commentaire',
			'1 commentaire',
			'2 commentaires'
		]);
	});
});
