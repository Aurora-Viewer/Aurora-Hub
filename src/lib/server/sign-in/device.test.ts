import { describe, expect, it } from 'vitest';
import { countryOf, readDevice } from './device.ts';

describe('a browser', () => {
	const webkit = 'AppleWebKit/537.36 (KHTML, like Gecko)';
	it.each([
		['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox', 'Linux'],
		[
			`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${webkit} Chrome/143.0.0.0 Safari/537.36`,
			'Chrome',
			'Windows'
		],
		[
			`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${webkit} Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0`,
			'Edge',
			'Windows'
		],
		[
			`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${webkit} Version/18.2 Safari/605.1.15`,
			'Safari',
			'Mac'
		],
		[
			`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${webkit} Chrome/126.0.0.0 Safari/537.36 SecondLife/7.1.11`,
			'Second Life',
			'Windows'
		]
	])('on a computer: %s', (says, browser, system) => {
		expect(readDevice(says)).toEqual({ kind: 'computer', browser, system });
	});

	it.each([
		[
			'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
			{ kind: 'phone', browser: 'Safari', system: 'iPhone' }
		],
		[
			`Mozilla/5.0 (Linux; Android 10; K) ${webkit} Chrome/143.0.0.0 Mobile Safari/537.36`,
			{ kind: 'phone', browser: 'Chrome', system: 'Android' }
		],
		[
			`Mozilla/5.0 (Linux; Android 10; K) ${webkit} Chrome/143.0.0.0 Safari/537.36`,
			{ kind: 'tablet', browser: 'Chrome', system: 'Android' }
		],
		[
			'Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1',
			{ kind: 'tablet', browser: 'Chrome', system: 'iPad' }
		]
	])('in the hand: %s', (says, device) => {
		expect(readDevice(says)).toEqual(device);
	});

	it('that says something else gives nothing of its own words', () => {
		expect(readDevice('<b>nova.wren</b> curl/8')).toEqual({
			kind: 'computer',
			browser: null,
			system: null
		});
	});
});

describe('a country', () => {
	it.each([
		['Europe/Paris', 'FR'],
		['America/Argentina/Buenos_Aires', 'AR'],
		// Two names of one zone, and old codes that share it.
		['Asia/Kolkata', 'IN'],
		['Asia/Calcutta', 'IN'],
		['Europe/London', 'GB'],
		['Europe/Berlin', 'DE']
	])('is the one of the time zone: %s', (zone, country) => {
		expect(countryOf(zone)).toBe(country);
	});

	it.each(['', 'UTC', 'Etc/GMT+3', 'Europe/Nowhere', '../../etc', 'x'.repeat(5000)])(
		'is not guessed: %s',
		(zone) => {
			expect(countryOf(zone)).toBeUndefined();
		}
	);
});
