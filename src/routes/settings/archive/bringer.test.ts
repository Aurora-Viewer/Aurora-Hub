import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENTRIES_IN_A_PART } from '#lib/importing.ts';
import { anEntry } from '#lib/server/import/testing-archive.ts';
import { Bringer } from './bringer.svelte.ts';

// The page of the old task list without a browser: what leaves, and what it does with each answer.

let asked: number[][];
/** What the hub does with a part, instead of taking it. */
let instead: (turn: number) => Response | undefined;
let onclosed: () => void;
const file = (entries: unknown[]) => new File([JSON.stringify({ entries })], 'archive.json');
const many = (count: number) => Array.from({ length: count }, (_, turn) => anEntry(turn + 1, 'x'));
/** It tries again at once, and twice. */
const aBringer = () => new Bringer('/entries', onclosed, [0, 0]);

beforeEach(() => {
	asked = [];
	instead = () => undefined;
	onclosed = vi.fn();
	vi.stubGlobal('fetch', (_: string, { body }: { body: string }) => {
		const { entries } = JSON.parse(body) as { entries: { number: number }[] };
		asked.push(entries.map(({ number }) => number));
		return Promise.resolve(
			instead(asked.length) ??
				Response.json(entries.map(({ number }) => ({ is: number % 10 === 0 ? 'same' : 'new' })))
		);
	});
});
afterEach(() => vi.unstubAllGlobals());

describe('bringing the old list', () => {
	it('sends all of it in small parts, and counts what came', async () => {
		const it = aBringer();
		await it.choose(file([...many(ENTRIES_IN_A_PART + 20), { number: 7000 }]));
		expect([it.is, it.entries.length]).toEqual(['ready', ENTRIES_IN_A_PART + 20]);
		expect(it.failed).toEqual([{ number: 7000, why: 'unreadable' }]);
		expect(asked).toEqual([]);
		await it.go();
		expect(asked.map((part) => part.length)).toEqual([ENTRIES_IN_A_PART, 20]);
		expect([it.is, it.sent, it.added]).toEqual(['done', ENTRIES_IN_A_PART + 20, 108]);
	});

	it('counts what was brought up to date apart', async () => {
		instead = () => Response.json([{ is: 'new' }, { is: 'changed' }, { is: 'same' }]);
		const it = aBringer();
		await it.choose(file(many(3)));
		await it.go();
		expect([it.added, it.changed]).toEqual([1, 1]);
	});

	it('says what the hub did not take', async () => {
		instead = () => Response.json([{ is: 'new' }, { is: 'refused', why: 'long' }]);
		const it = aBringer();
		await it.choose(file(many(2)));
		await it.go();
		expect([it.is, it.added]).toEqual(['done', 1]);
		expect(it.failed).toEqual([{ number: 2, why: 'long' }]);
	});

	it('stops when the hub does not answer, and goes on from there', async () => {
		instead = (turn) => (turn > 1 ? new Response('', { status: 502 }) : undefined);
		const it = aBringer();
		await it.choose(file(many(ENTRIES_IN_A_PART + 1)));
		await it.go();
		expect([it.is, it.sent]).toEqual(['silent', ENTRIES_IN_A_PART]);
		expect(asked).toHaveLength(4);
		instead = () => undefined;
		await it.go();
		expect([it.is, it.sent]).toEqual(['done', ENTRIES_IN_A_PART + 1]);
		expect(asked.at(-1)).toEqual([ENTRIES_IN_A_PART + 1]);
	});

	it('stops when one presses Stop, once the part that left is there', async () => {
		const it = aBringer();
		instead = () => {
			it.stop();
			return undefined;
		};
		await it.choose(file(many(ENTRIES_IN_A_PART * 2)));
		await it.go();
		expect([it.is, it.sent]).toEqual(['stopped', ENTRIES_IN_A_PART]);
	});

	it('says so when one has to sign in again', async () => {
		instead = () => new Response('', { status: 403 });
		const it = aBringer();
		await it.choose(file(many(1)));
		await it.go();
		expect(it.is).toBe('stopped');
		expect(onclosed).toHaveBeenCalledOnce();
	});

	it('knows a file that is something else, and takes the right one after it', async () => {
		const it = aBringer();
		await it.choose(new File(['{"posts":[]}'], 'posts.json'));
		expect([it.is, it.wrong]).toEqual(['waiting', true]);
		await it.choose(file(many(1)));
		expect([it.is, it.wrong]).toEqual(['ready', false]);
	});
});
