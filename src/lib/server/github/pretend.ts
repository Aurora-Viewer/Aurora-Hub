import { generateKeyPairSync } from 'node:crypto';
import type { Answered, WayOut } from '../way-out.ts';

// GitHub on a PC, where the hub never reaches the real one: it says yes to everything, and forgets
// it all when the hub stops. This file is left out of a built hub.

const PROJECT = 'Aurora-Viewer/Made-Up';

const answer = (status: number, body?: unknown): Answered => ({
	status,
	headers: {},
	text: body === undefined ? '' : JSON.stringify(body)
});

/** Each way it is asked, and what it answers. */
const ANSWERS: [asked: RegExp, answer: (found: string[], body: unknown) => Answered][] = [
	[
		/^POST \/app-manifests\/[^/]+\/conversions$/,
		() =>
			answer(201, {
				id: 1,
				slug: 'aurora-hub-made-up',
				client_id: 'made-up',
				client_secret: 'made up',
				webhook_secret: 'made up',
				pem: generateKeyPairSync('rsa', {
					modulusLength: 2048,
					publicKeyEncoding: { type: 'spki', format: 'pem' },
					privateKeyEncoding: { type: 'pkcs1', format: 'pem' }
				}).privateKey
			})
	],
	[
		/^GET \/app\/installations$/,
		() =>
			answer(200, [
				{
					id: 1,
					html_url: 'https://github.com/organizations/Aurora-Viewer/settings/installations/1',
					account: { login: 'Aurora-Viewer' },
					suspended_at: null
				}
			])
	],
	[
		/^POST \/app\/installations\/1\/access_tokens$/,
		() =>
			answer(201, {
				token: 'made up',
				expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString()
			})
	],
	[
		/^GET \/installation\/repositories\b/,
		() => answer(200, { total_count: 1, repositories: [{ full_name: PROJECT }] })
	]
];

export const pretendGitHub: WayOut = (_, { method, path, body }) => {
	const asked = `${method} ${path}`;
	for (const [known, say] of ANSWERS) {
		const found = known.exec(asked);
		if (found) return Promise.resolve(say(found, body ? JSON.parse(body) : undefined));
	}
	return Promise.resolve(answer(404, { message: 'Not Found' }));
};
