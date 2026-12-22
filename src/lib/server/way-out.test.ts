import { createServer, request, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SiteAway, throughFiles } from './way-out.ts';

// A site at the other end of a file, as on the server. Windows calls such a file a pipe.
let folder: string;
let site: Server;
const seen: { method?: string; url?: string; host?: string; agent?: string; body: string }[] = [];

beforeAll(async () => {
	const own = await mkdtemp(join(tmpdir(), 'hub-'));
	folder = process.platform === 'win32' ? join('\\\\.\\pipe', own.replace(/\W/g, '-')) : own;
	site = createServer((asked, answer) => {
		void (async () => {
			let body = '';
			for await (const part of asked) body += String(part);
			const { method = '', url = '', headers } = asked;
			seen.push({ method, url, host: headers.host!, agent: headers['user-agent']!, body });
			if (url === '/gone') return void asked.socket.destroy();
			if (url === '/long') return void answer.end('x'.repeat(9 * 1024 * 1024));
			answer.writeHead(201, { 'x-kind': 'test' }).end(`é ${body}`);
		})();
	});
	await new Promise<void>((there) => site.listen(join(folder, 'api.example'), there));
	return () => rm(own, { recursive: true, force: true });
});
afterAll(() => {
	site.close();
});

describe('the way out', () => {
	it('leads to the site its file names', async () => {
		const out = throughFiles(folder, request);
		const answer = await out('api.example', { method: 'POST', path: '/one?a=1', body: 'ça' });
		expect(answer).toMatchObject({ status: 201, text: 'é ça', headers: { 'x-kind': 'test' } });
		expect(seen.at(-1)).toEqual({
			method: 'POST',
			url: '/one?a=1',
			host: 'api.example',
			agent: 'aurora-hub',
			body: 'ça'
		});
	});

	it('says that the site is away when it hangs up, or says far too much', async () => {
		const out = throughFiles(folder, request);
		for (const path of ['/gone', '/long']) {
			await expect(out('api.example', { method: 'GET', path })).rejects.toBeInstanceOf(SiteAway);
		}
	});

	it('leads nowhere else', async () => {
		const out = throughFiles(folder, request);
		await expect(out('other.example', { method: 'GET', path: '/' })).rejects.toBeInstanceOf(
			SiteAway
		);
	});
});
