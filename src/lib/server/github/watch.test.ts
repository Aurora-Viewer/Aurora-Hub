import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Database } from '../db/index.ts';
import { SiteAway } from '../way-out.ts';
import { followGitHub, followWhatMoved } from './follow.ts';
import { hurry, startGitHub } from './watch.ts';

// When the hub looks, and how much it looks at. What a look does: follow.test.ts.

vi.mock('./follow.ts', () => ({ followGitHub: vi.fn(), followWhatMoved: vi.fn() }));
vi.mock('./tell.ts', () => ({ tellGitHub: vi.fn() }));
vi.mock('./connection.ts', () => ({ readMeans: () => Promise.resolve(undefined) }));

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const after = (time: number) => vi.advanceTimersByTimeAsync(time);
/** The looks since the last time. */
const looks = () => {
	const all = [followGitHub, followWhatMoved].map((look) => vi.mocked(look).mock.calls.length);
	vi.clearAllMocks();
	return { whole: all[0], quick: all[1] };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('looks at what moved when GitHub calls, and at everything every ten minutes', async () => {
	startGitHub({} as Database);
	await after(5 * SECOND);
	expect(looks()).toEqual({ whole: 1, quick: 0 });
	// Nothing called.
	await after(5 * MINUTE);
	expect(looks()).toEqual({ whole: 0, quick: 0 });
	for (let call = 0; call < 5; call += 1) hurry();
	await after(2 * SECOND);
	expect(looks()).toEqual({ whole: 0, quick: 1 });
	hurry(false);
	await after(MINUTE);
	expect(looks()).toEqual({ whole: 0, quick: 1 });

	// GitHub did not answer: the hub asks again by itself.
	vi.mocked(followWhatMoved).mockRejectedValueOnce(new SiteAway('away'));
	hurry();
	await after(10 * SECOND);
	expect(looks()).toEqual({ whole: 0, quick: 1 });
	await after(MINUTE);
	expect(looks()).toEqual({ whole: 0, quick: 1 });
	await after(MINUTE);
	expect(looks()).toEqual({ whole: 0, quick: 0 });

	await after(3 * MINUTE);
	expect(looks()).toEqual({ whole: 1, quick: 0 });
	hurry(true, true);
	await after(10 * SECOND);
	expect(looks()).toEqual({ whole: 1, quick: 0 });
});
