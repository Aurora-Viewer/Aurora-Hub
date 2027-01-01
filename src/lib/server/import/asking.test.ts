import { expect, it } from 'vitest';
import { again, each } from './asking.ts';

it('does a few at a time, and gives all of them in order', async () => {
	let now = 0;
	let most = 0;
	const made = await each(
		[30, 10, 20, 5],
		async (time) => {
			most = Math.max(most, ++now);
			await new Promise((over) => setTimeout(over, time));
			now--;
			return time * 2;
		},
		2
	);
	expect(made).toEqual([60, 20, 40, 10]);
	expect(most).toBe(2);
});

it('asks again a few times, then says why not', async () => {
	let turns = 0;
	const failing = (until: number) => () => {
		if (++turns < until) throw new Error('not yet');
		return Promise.resolve('there');
	};
	expect(await again(failing(3), () => Promise.resolve())).toBe('there');
	turns = 0;
	await expect(again(failing(99), () => Promise.resolve())).rejects.toThrow('not yet');
	expect(turns).toBe(4);
});
