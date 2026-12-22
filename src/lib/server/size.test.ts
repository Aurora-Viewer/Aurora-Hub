import { describe, expect, it } from 'vitest';
import { isSmall, readSmallJson } from './size.ts';

const send = (body: BodyInit | null, headers: Record<string, string> = {}) =>
	new Request('https://hub.example', { method: 'POST', body, headers });

describe('the size of a request', () => {
	it('is small for a name or a code, or without anything in it', () => {
		expect(isSmall(new Request('https://hub.example'))).toBe(true);
		expect(isSmall(send('code=482913', { 'content-length': '11' }))).toBe(true);
	});

	it('is not small when it is large, or when it does not say', () => {
		expect(isSmall(send('x', { 'content-length': '20000000' }))).toBe(false);
		expect(isSmall(send('x', { 'content-length': 'a lot' }))).toBe(false);
		expect(isSmall(send('x'))).toBe(false);
	});
});

describe('a small JSON', () => {
	it('is read', async () => {
		expect(await readSmallJson(send('{"key":"é"}'))).toEqual({ key: 'é' });
	});

	it('is nothing when it is too large, cut or absent', async () => {
		expect(await readSmallJson(send(JSON.stringify('x'.repeat(70_000))))).toBeUndefined();
		expect(await readSmallJson(send('{"key":'))).toBeUndefined();
		expect(await readSmallJson(send(null))).toBeUndefined();
	});
});
