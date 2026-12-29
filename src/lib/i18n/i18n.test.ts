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

	// Someone who speaks to their computer says what they read on the button. What is between brackets
	// does not count.
	it.each(LOCALES)('call the vote by the words on its button, in their order (%s)', async (l) => {
		const { post } = await loadMessages(l);
		for (const kind of KINDS) {
			for (const name of [post.vote[kind](142), post.voteToSignIn[kind](142)]) {
				expect(name.replaceAll(/[(（].*?[)）]|[\p{P}\s]/gu, '')).toContain(
					`${post.voteWord[kind].replaceAll(/\s/gu, '')}142`
				);
			}
		}
	});

	it('say how long ago', () => {
		const now = new Date('2026-06-15T12:00:00Z');
		const before = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
		const day = 24 * 60;
		expect(
			[0.5, 1, 59, 60, day, 3 * day, 8 * day, 40 * day].map((m) => en.ago(before(m), now))
		).toEqual([
			'just now',
			'1 minute ago',
			'59 minutes ago',
			'1 hour ago',
			'yesterday',
			'3 days ago',
			'last week',
			'last month'
		]);
		// A comment written while the page is made is not from the future.
		expect(fr.ago(before(-1), now)).toBe('à l’instant');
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
