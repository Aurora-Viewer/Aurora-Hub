import { generateKeyPairSync, verify } from 'node:crypto';
import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it } from 'vitest';
import { SiteAway, type Answered, type Asked } from '../way-out.ts';
import {
	BY_ITSELF,
	chooseProjectAt,
	GitHubApp,
	GitHubRefused,
	leaveFor,
	manifestOf,
	signedBy,
	takeApp,
	type AppKeys
} from './app.ts';
import { isFromGitHub } from './webhook.ts';

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
	modulusLength: 2048,
	publicKeyEncoding: { type: 'spki', format: 'pem' },
	privateKeyEncoding: { type: 'pkcs1', format: 'pem' }
});
const keys: AppKeys = {
	id: 1,
	slug: 'made-up',
	clientId: 'Iv1.made-up',
	clientSecret: 'made up',
	pem: privateKey,
	webhookSecret: 'made up'
};

const asked: (Asked & { host: string })[] = [];
let answers: Record<string, Partial<Omit<Answered, 'text'>> & { json?: unknown }>;
const out = (host: string, one: Asked): Promise<Answered> => {
	asked.push({ host, ...one });
	const { json, ...found } = answers[`${one.method} ${one.path}`] ?? { status: 404 };
	return Promise.resolve({
		status: 200,
		headers: {},
		text: json === undefined ? '' : JSON.stringify(json),
		...found
	});
};

const ours = {
	id: 7,
	html_url: 'https://github.example/7',
	account: { login: 'aurora-viewer' },
	suspended_at: null
};
const one = { total_count: 1, repositories: [{ full_name: 'Aurora-Viewer/Made-Up' }] };

beforeEach(() => {
	asked.length = 0;
	answers = {
		'GET /app/installations': { json: [{ ...ours, id: 3, account: { login: 'other' } }, ours] },
		'POST /app/installations/7/access_tokens': {
			status: 201,
			json: { token: 'a pass', expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString() }
		},
		'GET /installation/repositories?per_page=2': { json: one }
	};
});

describe('the app on GitHub', () => {
	it('says who it is for a few minutes, signed with its key', () => {
		const now = new Date('2026-12-22T12:00:00Z');
		const [head = '', said = '', signature = ''] = signedBy(keys, now).split('.');
		const right = verify(
			'sha256',
			Buffer.from(`${head}.${said}`),
			publicKey,
			Buffer.from(signature, 'base64url')
		);
		expect(right).toBe(true);
		const { iat, exp, iss } = JSON.parse(Buffer.from(said, 'base64url').toString()) as {
			iat: number;
			exp: number;
			iss: string;
		};
		expect(iss).toBe('Iv1.made-up');
		expect(iat * 1000).toBeLessThan(now.getTime());
		expect(exp - iat).toBeLessThanOrEqual(10 * 60);
	});

	it('writes issues by itself, and reviews only for who wrote them', () => {
		const { default_permissions: may, hook_attributes: calls } = manifestOf(
			'https://hub.example',
			false
		);
		const written = Object.entries(may).filter(([, how]) => how !== 'read');
		expect(written).toEqual([
			['issues', 'write'],
			['pull_requests', 'write']
		]);
		expect(Object.entries(BY_ITSELF).filter(([, how]) => how !== 'read')).toEqual([
			['issues', 'write']
		]);
		expect(calls.url).toBe('https://hub.example/github');
	});

	it('is taken once, with the word GitHub came back with', async () => {
		answers['POST /app-manifests/a%2Fword/conversions'] = {
			status: 201,
			json: {
				id: 1,
				slug: 'made-up',
				client_id: 'Iv1.made-up',
				client_secret: 'made up',
				pem: privateKey,
				webhook_secret: 'made up',
				owner: {}
			}
		};
		expect(await takeApp(out, 'a/word')).toEqual(keys);
		await expect(takeApp(out, 'again')).rejects.toBeInstanceOf(GitHubRefused);
	});

	it('finds the project it was installed in', async () => {
		expect(await new GitHubApp(out, keys).findPlace()).toEqual({
			installation: 7,
			project: 'Aurora-Viewer/Made-Up',
			manage: 'https://github.example/7'
		});
	});

	it('has no project elsewhere, nor while it is suspended', async () => {
		answers['GET /app/installations'] = {
			json: [{ ...ours, suspended_at: '2026-12-01T00:00:00Z' }]
		};
		expect(await new GitHubApp(out, keys).findPlace()).toBeUndefined();
		answers['GET /app/installations'] = { json: [{ ...ours, account: { login: 'other' } }] };
		expect(await new GitHubApp(out, keys).findPlace()).toBeUndefined();
	});

	it('says when there are several projects, or none', async () => {
		answers['GET /installation/repositories?per_page=2'] = { json: { ...one, total_count: 12 } };
		expect(await new GitHubApp(out, keys).findPlace()).toBe('several');
		answers['GET /installation/repositories?per_page=2'] = {
			json: { total_count: 0, repositories: [] }
		};
		expect(await new GitHubApp(out, keys).findPlace()).toBeUndefined();
	});

	it('uses its pass again, until it is nearly over', async () => {
		const app = new GitHubApp(out, keys);
		const passes = () => asked.filter(({ path }) => path.endsWith('access_tokens')).length;
		answers['GET /one'] = { json: 1 };
		await app.ask(7, 'GET', '/one');
		await app.ask(7, 'GET', '/one');
		expect(passes()).toBe(1);
		expect(asked.at(-1)?.headers?.authorization).toBe('Bearer a pass');
		answers['POST /app/installations/7/access_tokens'] = {
			json: { token: 'short', expires_at: new Date(Date.now() + 60 * 1000).toISOString() }
		};
		const other = new GitHubApp(out, keys);
		await other.ask(7, 'GET', '/one');
		await other.ask(7, 'GET', '/one');
		expect(passes()).toBe(3);
	});

	it('tells a bad day from a refusal', async () => {
		const app = new GitHubApp(out, keys);
		answers['GET /one'] = { status: 503 };
		await expect(app.ask(7, 'GET', '/one')).rejects.toBeInstanceOf(SiteAway);
		answers['GET /one'] = { status: 403, headers: { 'retry-after': '60' } };
		await expect(app.ask(7, 'GET', '/one')).rejects.toBeInstanceOf(SiteAway);
		answers['GET /one'] = { status: 403 };
		await expect(app.ask(7, 'GET', '/one')).rejects.toMatchObject({ status: 403 });
	});
});

describe('leaving for GitHub', () => {
	const leave = (address: string) => {
		try {
			return leaveFor(address);
		} catch (thrown) {
			return isRedirect(thrown) ? thrown.location : 'refused';
		}
	};

	it('goes there, or stays here', () => {
		for (const address of [chooseProjectAt('aurora-hub'), '/settings?github=failed']) {
			expect(leave(address)).toBe(address);
		}
		expect(leave('https://github.com.example/apps')).toBe('refused');
	});
});

describe('a call of GitHub', () => {
	// The example of GitHub's own documentation.
	const secret = "It's a Secret to Everybody";
	const said = 'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17';

	it('is known by its signature', () => {
		expect(isFromGitHub(secret, Buffer.from('Hello, World!'), said)).toBe(true);
		expect(isFromGitHub(secret, Buffer.from('Hello, World?'), said)).toBe(false);
		expect(isFromGitHub('another', Buffer.from('Hello, World!'), said)).toBe(false);
		expect(isFromGitHub(secret, Buffer.from('Hello, World!'), null)).toBe(false);
	});
});
