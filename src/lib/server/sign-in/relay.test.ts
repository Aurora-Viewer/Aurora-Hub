import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD, ObjectAway, PATIENCE, Relay, SILENCE, type Task } from './relay.ts';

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
		await vi.advanceTimersByTimeAsync(HOLD);
		expect(await next).toEqual([]);
	});

	it('whose call was cut takes nothing with it', async () => {
		const cut = new AbortController();
		const lost = relay.next(cut.signal);
		cut.abort();
		expect(await lost).toEqual([]);
		const told = relay.tell(NOVA.key, 'Hello');
		only(await relay.next(here));
		await expect(told).resolves.toBeUndefined();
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

it('a hub that stops lets the object and the people go', async () => {
	const given = expect(relay.who('nova.wren')).rejects.toBeInstanceOf(ObjectAway);
	only(await relay.next(here));
	const call = relay.next(here);
	relay.close();
	await given;
	expect(await call).toEqual([]);
	await expect(relay.who('nova.wren')).rejects.toBeInstanceOf(ObjectAway);
});
