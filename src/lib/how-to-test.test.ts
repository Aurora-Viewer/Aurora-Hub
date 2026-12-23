import { describe, expect, it } from 'vitest';
import { readHowToTest, readPullTitle } from './how-to-test.ts';
import { LONGEST_STEP, MOST_STEPS } from './tests.ts';

const pull = (section: string) => `Closes #12

## What it is for
1. Not a step.

## How to test
${section}
## Tests
1. Not a step either.
`;

describe('the steps of a pull request', () => {
	it('reads what to do, and what to expect after it', () => {
		const { steps, cut } = readHowToTest(
			pull(`
<!-- Numbered steps, each one with a line "Expect:". -->
1. Open the **mini-map**.
   Expect: it opens beside the \`chat\`.
2) Zoom in
   until the names show.

   *Expected result:* every name
   can be read.
3. Close it.
`)
		);
		expect(steps).toEqual([
			{ text: 'Open the mini-map.', expect: 'it opens beside the chat.' },
			{ text: 'Zoom in until the names show.', expect: 'every name can be read.' },
			{ text: 'Close it.', expect: '' }
		]);
		expect(cut).toBe(false);
	});

	it.each(['Expect:', 'Expected:', 'expected result:', '**Expect:**', '- Expected results:'])(
		'knows "%s"',
		(word) => {
			expect(readHowToTest(pull(`1. Sit.\n${word} you sit.\n`)).steps).toEqual([
				{ text: 'Sit.', expect: 'you sit.' }
			]);
		}
	);

	it('keeps a list inside its step', () => {
		const { steps } = readHowToTest(
			pull('1. Try each one:\n   1. the map\n   2. the radar\n2. Log out.\n')
		);
		expect(steps.map(({ text }) => text)).toEqual([
			'Try each one:\n1. the map\n2. the radar',
			'Log out.'
		]);
	});

	it('takes a smaller title and a block of code for a part of the section', () => {
		const { steps } = readHowToTest(
			pull('### On a PC\n1. Start it with\n```\n# a word\n```\n### Elsewhere\n2. Close it.\n')
		);
		expect(steps).toHaveLength(2);
	});

	it.each(['Not applicable.', '', 'Look at it, it is better.'])('finds nothing in "%s"', (text) => {
		expect(readHowToTest(pull(`${text}\n`))).toEqual({ steps: [], cut: false });
	});

	it('finds nothing where the section is not there', () => {
		expect(readHowToTest('1. Just a list.').steps).toEqual([]);
		expect(readHowToTest('').steps).toEqual([]);
	});

	it('is no longer than a test can be', () => {
		const long = Array.from({ length: MOST_STEPS + 2 }, () => `1. ${'word '.repeat(200)}`);
		const { steps, cut } = readHowToTest(pull(`${long.join('\n')}\n`));
		expect(steps).toHaveLength(MOST_STEPS);
		expect(steps[0]?.text).toHaveLength(LONGEST_STEP);
		expect(cut).toBe(true);
	});
});

describe('the title of a pull request', () => {
	it('loses what is there for the project', () => {
		expect(readPullTitle('fix(chat): keep the size of the window')).toBe(
			'Keep the size of the window'
		);
		expect(readPullTitle('feat!: new camera')).toBe('New camera');
		expect(readPullTitle('Keep it: always')).toBe('Keep it: always');
	});
});
