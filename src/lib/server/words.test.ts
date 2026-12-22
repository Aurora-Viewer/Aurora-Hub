import { describe, expect, it } from 'vitest';
import { MOST_WORDS, wordsOf, wordsToKeep } from './words.ts';

const words = (text: string) => [...wordsOf(text).keys()];

describe('the words of a text', () => {
	it('are the same for the same thing said another way', () => {
		for (const [one, other] of [
			['The viewer freezes', 'It is freezing!'],
			['My inventories', 'the inventory'],
			['It stopped', 'Stops'],
			['Mini-map', 'the MINIMAP'],
			['tps', 'Teleporting'],
			['Écran figé', 'ecran fige'],
			['l’inventaire', "d'inventaire"]
		] as const) {
			expect(words(one)).toEqual(words(other));
			expect(words(one)).not.toEqual([]);
		}
	});

	it('leave out what says nothing', () => {
		expect(words("When I don't use the viewer, it's still there")).toEqual([]);
		expect(words('Quand je suis dans la région')).toEqual(['suis', 'region']);
		expect(words(' … ! 🙂 ')).toEqual([]);
	});

	it('are found in Japanese, which has no spaces', () => {
		expect(words('日本語入力の候補が見えない')).toEqual(expect.arrayContaining(['入力', '候補']));
	});

	it('are shown as they were typed', () => {
		expect(wordsOf('Teleporting').get('teleport')).toBe('Teleporting');
	});

	it('are not without an end', () => {
		const long = Array.from({ length: 300 }, (_, index) => `word${String(index)}`).join(' ');
		expect(words(long)).toHaveLength(MOST_WORDS);
	});
});

it('a post keeps the words of its text, not its formatting', () => {
	expect(wordsToKeep('Grey screen', '**Teleport** to [here](https://example.com/abc)')).toEqual({
		titleWords: ['grey', 'screen'],
		bodyWords: ['teleport']
	});
});
