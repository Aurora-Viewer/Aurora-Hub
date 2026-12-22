import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	HOLD,
	NEWS_PATIENCE,
	ObjectAway,
	PACE,
	PATIENCE,
	Relay,
	SILENCE,
	type Task
} from './relay.ts';

const NOVA = { key: 'a0000000-0000-4000-8000-000000000001', username: 'nova.wren' };
const here = new AbortController().signal;

let relay: Relay;
beforeEach(() => {
	vi.useFakeTimers();
	relay = new Relay();
});
afterEach(() => {
	vi.useRealTimers();
});

/** The task an object was given, when it has to be exactly one. */
function only(tasks: Task[]): Task {
	expect(tasks).toHaveLength(1);
	return tasks[0] as Task;
}

describe('the object in Second Life', () => {
	it('is given a name as soon as someone types one, and its answer comes back', async () => {
		const call = relay.next(here);
		const answer = relay.who('nova.wren');
		const task = only(await call);
		expect(task).toMatchObject({ who: 'nova.wren' });
		relay.answer(task.id, NOVA);
		expect(await answer).toEqual(NOVA);
	});

	it('finds what was asked while it was busy', async () => {
		const names = [relay.who('nova.wren'), relay.who('nobody')];
		const tasks = await relay.next(here);
		expect(tasks).toHaveLength(2);
		relay.answer(tasks[0]?.id ?? '', NOVA);
		relay.answer(tasks[1]?.id ?? '', null);
		expect(await Promise.all(names)).toEqual([NOVA, null]);
	});

	it('leaves with nothing before Second Life gives up on the call', async () => {
		const call = relay.next(here);
		await vi.advanceTimersByTimeAsync(HOLD);
		expect(await call).toEqual([]);
		expect(HOLD).toBeLessThan(60_000);
	});

	it('may restart with a name in hand: the next call gets it again', async () => {
		const answer = relay.who('nova.wren');
		only(await relay.next(here));
		const next = relay.next(here);
		await vi.advanceTimersByTimeAsync(6_000);
		relay.answer(only(await next).id, NOVA);
		expect(await answer).toEqual(NOVA);
	});

	it('is given a message once, never twice', async () => {
		const told = relay.tell(NOVA.key, 'Hello');
		expect(only(await relay.next(here))).toMatchObject({ tell: NOVA.key, text: 'Hello' });
		await told;
		const next = relay.next(here);
		await vi.advanceTimersByTimeAsync(PACE + HOLD);
		expect(await next).toEqual([]);
	});

	it('whose call was cut takes nothing with it', async () => {
		const cut = new AbortController();
		const lost = relay.next(cut.signal);
		cut.abort();
		expect(await lost).toEqual([]);
		const told = relay.tell(NOVA.key, 'Hello');
		const next = relay.next(here);
		await vi.advanceTimersByTimeAsync(PACE);
		only(await next);
		await expect(told).resolves.toBeUndefined();
	});
});

describe('the news', () => {
	it('lets the names and the codes go first, then leaves one at a time', async () => {
		const news = [relay.tellLater(NOVA.key, 'One'), relay.tellLater(NOVA.key, 'Two')];
		const code = relay.tell(NOVA.key, 'Your code');
		expect(only(await relay.next(here, 'a'))).toMatchObject({ text: 'Your code' });
		await code;
		expect(only(await relay.next(here, 'b'))).toMatchObject({ text: 'One' });
		expect(only(await relay.next(here, 'c'))).toMatchObject({ text: 'Two' });
		await Promise.all(news);
	});

	it('leaves at once with an object that was waiting', async () => {
		const call = relay.next(here);
		const told = relay.tellLater(NOVA.key, 'News');
		expect(only(await call)).toMatchObject({ tell: NOVA.key, text: 'News' });
		await told;
	});

	it('is not said when no object comes, and the hub hears it', async () => {
		const told = expect(relay.tellLater(NOVA.key, 'News')).rejects.toBeInstanceOf(ObjectAway);
		await vi.advanceTimersByTimeAsync(NEWS_PATIENCE);
		await told;
		const call = relay.next(here);
		await vi.advanceTimersByTimeAsync(HOLD);
		expect(await call).toEqual([]);
	});
});

// https://wiki.secondlife.com/wiki/LlHTTPRequest: 25 calls in 20 seconds for one object, and an
// answer within 60 seconds.
describe('the limits of Second Life', () => {
	it('an object that finds work each time still calls 20 times in 20 seconds at most', async () => {
		let calls = 0;
		const until = Date.now() + 20_000;
		const object = (async () => {
			while (Date.now() < until) {
				void relay.who('nova.wren').catch(() => {});
				calls += 1;
				for (const task of await relay.next(here, 'one')) relay.answer(task.id, NOVA);
			}
		})();
		await vi.advanceTimersByTimeAsync(21_000);
		await object;
		expect(calls).toBeLessThanOrEqual(21);
		expect(calls).toBeGreaterThan(15);
	});

	it('another object does not wait for the first one', async () => {
		void relay.tell(NOVA.key, 'One');
		only(await relay.next(here, 'one'));
		void relay.tell(NOVA.key, 'Two');
		only(await relay.next(here, 'two'));
	});

	it('never keeps a call as long as Second Life does', () => {
		expect(HOLD + PACE).toBeLessThan(60_000 / 2);
	});
});

describe('without the object', () => {
	it('nobody waits longer than they should', async () => {
		const answer = expect(relay.who('nova.wren')).rejects.toBeInstanceOf(ObjectAway);
		await vi.advanceTimersByTimeAsync(PATIENCE);
		await answer;
		// What nobody waits for any more is not given either.
		const call = relay.next(here);
		await vi.advanceTimersByTimeAsync(HOLD);
		expect(await call).toEqual([]);
	});

	it('the page says it at once after a long silence', async () => {
		await vi.advanceTimersByTimeAsync(SILENCE + 1);
		await expect(relay.who('nova.wren')).rejects.toBeInstanceOf(ObjectAway);
	});
});

it('the hub knows whether an object is there, and when one last called', async () => {
	expect(relay.presence()).toEqual({ here: false, last: undefined });
	const call = relay.next(here);
	await vi.advanceTimersByTimeAsync(HOLD);
	await call;
	const at = new Date();
	expect(relay.presence()).toEqual({ here: true, last: at });
	await vi.advanceTimersByTimeAsync(SILENCE + 1);
	expect(relay.presence()).toEqual({ here: false, last: at });
});

it('a hub that stops lets the object and the people go', async () => {
	const given = expect(relay.who('nova.wren')).rejects.toBeInstanceOf(ObjectAway);
	only(await relay.next(here));
	const call = relay.next(here);
	const early = relay.next(here);
	const news = expect(relay.tellLater(NOVA.key, 'News')).rejects.toBeInstanceOf(ObjectAway);
	relay.close();
	await Promise.all([given, news]);
	expect(await Promise.all([call, early])).toEqual([[], []]);
	await expect(relay.who('nova.wren')).rejects.toBeInstanceOf(ObjectAway);
});
