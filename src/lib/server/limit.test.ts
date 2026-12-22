import { expect, it } from 'vitest';
import { homeOf, HourlyLimit } from './limit.ts';

const MINUTE = 60_000;

it('stops one address, not the others, and forgets after an hour', () => {
	const limit = new HourlyLimit(2);
	expect(limit.take('192.0.2.1', 0)).toBeUndefined();
	expect(limit.take('192.0.2.1', 10 * MINUTE)).toBeUndefined();
	expect(limit.take('192.0.2.1', 20 * MINUTE)).toEqual({ minutes: 40 });
	expect(limit.take('192.0.2.2', 20 * MINUTE)).toBeUndefined();
	expect(limit.take('192.0.2.1', 61 * MINUTE)).toBeUndefined();
	expect(limit.take('192.0.2.1', 62 * MINUTE)).toEqual({ minutes: 8 });
});

it('takes the addresses of one home as one', () => {
	expect(homeOf('2001:db8:1:2:a:b:c:d')).toBe('2001:db8:1:2');
	expect(homeOf('2001:db8:1:2::9')).toBe('2001:db8:1:2');
	expect(homeOf('2001:db8::9')).toBe('2001:db8:0:0');
	expect(homeOf('::1')).toBe('0:0:0:0');
	expect(homeOf('::ffff:192.0.2.1')).toBe('::ffff:192.0.2.1');
	expect(homeOf('192.0.2.1')).toBe('192.0.2.1');
});
