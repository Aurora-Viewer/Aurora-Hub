import { sign } from 'node:crypto';
import { redirect } from '@sveltejs/kit';
import { ORGANIZATION } from '../../github.ts';
import { SiteAway, type Answered, type Asked, type WayOut } from '../way-out.ts';

// Speaking to GitHub as the app "Aurora Hub". It signs with its own key to get a pass of an hour,
// for the one project it was given.

const API = 'api.github.com';
/** What it asks of someone is on GitHub's own site: account.ts. */
export const GITHUB = 'github.com';
const MINUTE = 60 * 1000;

/** What GitHub gives when the app is made. It stays on this server, locked: src/lib/server/sealed.ts. */
export interface AppKeys {
	id: number;
	slug: string;
	clientId: string;
	clientSecret: string;
	/** What it signs with. */
	pem: string;
	/** What GitHub signs with, when it calls the hub. */
	webhookSecret: string;
}

/** Where it was installed. */
export interface Place {
	installation: number;
	/** "Aurora-Viewer/Aurora-Viewer". */
	project: string;
	/** The page of the installation on GitHub. */
	manage: string;
}

/** GitHub answered that it will not. */
export class GitHubRefused extends Error {
	readonly status: number;
	constructor(status: number, path: string, text: string) {
		super(`GitHub answered ${String(status)} to ${path}: ${text.slice(0, 300)}`);
		this.status = status;
	}
}

/** What the hub does by itself: it writes issues, and only reads the rest. */
export const BY_ITSELF = {
	actions: 'read',
	checks: 'read',
	contents: 'read',
	issues: 'write',
	merge_queues: 'read',
	metadata: 'read',
	pull_requests: 'read',
	statuses: 'read'
} as const;

/** Where GitHub sends someone back to, once they said that an account is theirs. */
export const LINKED = '/profile/github/back';
export const linkedAt = (site: string): string => site + LINKED;

/**
 * What the app may do and hears about. A review is only ever written for someone who wrote it on the
 * hub, in their own name: what the hub does by itself is above.
 */
export function manifestOf(site: string, isTest: boolean) {
	return {
		name: isTest ? 'Aurora Hub (test)' : 'Aurora Hub',
		description: 'Creates the issues of what the team starts on Aurora Hub, and follows them.',
		url: site,
		hook_attributes: { url: `${site}/github`, active: true },
		redirect_url: `${site}/settings/github/made`,
		setup_url: `${site}/settings/github/chosen`,
		setup_on_update: true,
		callback_urls: [linkedAt(site)],
		public: false,
		default_permissions: { ...BY_ITSELF, pull_requests: 'write' },
		default_events: ['check_suite', 'issues', 'pull_request', 'pull_request_review', 'release']
	};
}

/** GitHub's page that makes the app, for the organization. */
export const makeAppAt = (state: string) =>
	`https://github.com/organizations/${ORGANIZATION}/settings/apps/new?state=${state}`;

/** GitHub's page that asks which project it is for. */
export const chooseProjectAt = (slug: string) =>
	`https://github.com/apps/${encodeURIComponent(slug)}/installations/new`;

/** Off to a page of GitHub, or of the hub in its place on a PC. Never to another site. */
export const leaveFor = (address: string): never =>
	redirect(303, address, { external: [`https://${GITHUB}`] });

const base64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Says who the app is, for a few minutes: what GitHub asks before it gives a pass. */
export function signedBy({ clientId, pem }: Pick<AppKeys, 'clientId' | 'pem'>, now: Date): string {
	const seconds = Math.floor(now.getTime() / 1000);
	// A minute ago, for a clock that is a little ahead.
	const said = `${base64({ alg: 'RS256', typ: 'JWT' })}.${base64({
		iat: seconds - 60,
		exp: seconds + 8 * 60,
		iss: clientId
	})}`;
	return `${said}.${sign('sha256', Buffer.from(said), pem).toString('base64url')}`;
}

interface Said extends Pick<Asked, 'method' | 'path'> {
	host?: string;
	body?: object | undefined;
	/** "Bearer" or "Basic", then the secret. */
	authorization?: string;
}

/** Says one thing to GitHub, and gives what it answers. */
export async function say(
	out: WayOut,
	{ host = API, method, path, body, authorization }: Said
): Promise<unknown> {
	const { status, headers, text }: Answered = await out(host, {
		method,
		path,
		headers: {
			accept: host === API ? 'application/vnd.github+json' : 'application/json',
			'x-github-api-version': '2026-03-10',
			...(authorization && { authorization }),
			...(body && { 'content-type': 'application/json' })
		},
		...(body && { body: JSON.stringify(body) })
	});
	// Too many requests, or a bad day: it will be better later.
	const tooMany = headers['retry-after'] || headers['x-ratelimit-remaining'] === '0';
	const wait = status === 429 || (status === 403 && tooMany) || status >= 500;
	if (wait) throw new SiteAway(`GitHub answered ${String(status)}`);
	if (status < 200 || status > 299) throw new GitHubRefused(status, path, text);
	try {
		return text ? (JSON.parse(text) as unknown) : undefined;
	} catch (reason) {
		throw new SiteAway('GitHub did not answer with JSON', { cause: reason });
	}
}

interface MadeApp {
	id: number;
	slug: string;
	client_id: string;
	client_secret: string;
	pem: string;
	webhook_secret: string;
}

/** The app that was just made, for the word GitHub came back with. It works once. */
export async function takeApp(out: WayOut, word: string): Promise<AppKeys> {
	const path = `/app-manifests/${encodeURIComponent(word)}/conversions`;
	const made = (await say(out, { method: 'POST', path })) as MadeApp;
	return {
		id: made.id,
		slug: made.slug,
		clientId: made.client_id,
		clientSecret: made.client_secret,
		pem: made.pem,
		webhookSecret: made.webhook_secret
	};
}

/** GitHub, as the app sees it. */
export class GitHubApp {
	readonly #out: WayOut;
	readonly #keys: AppKeys;
	#pass: { installation: number; token: string; until: number } | undefined;

	constructor(out: WayOut, keys: AppKeys) {
		this.#out = out;
		this.#keys = keys;
	}

	/** Asks as the app itself: only for what is about the app. */
	async asItself(method: Asked['method'], path: string, body?: object): Promise<unknown> {
		const authorization = `Bearer ${signedBy(this.#keys, new Date())}`;
		return say(this.#out, { method, path, body, authorization });
	}

	/** Asks as the app in the project it was installed in. */
	async ask(
		installation: number,
		method: Asked['method'],
		path: string,
		body?: object
	): Promise<unknown> {
		const authorization = `Bearer ${await this.#passFor(installation)}`;
		return say(this.#out, { method, path, body, authorization });
	}

	async #passFor(installation: number): Promise<string> {
		const now = Date.now();
		if (this.#pass?.installation === installation && this.#pass.until > now) {
			return this.#pass.token;
		}
		const path = `/app/installations/${String(installation)}/access_tokens`;
		const given = (await this.asItself('POST', path, { permissions: BY_ITSELF })) as {
			token: string;
			expires_at: string;
		};
		this.#pass = {
			installation,
			token: given.token,
			until: Date.parse(given.expires_at) - 5 * MINUTE
		};
		return given.token;
	}

	/** The project it was installed in. Nothing when there is none; "several" when it has to be one. */
	async findPlace(): Promise<Place | 'several' | undefined> {
		const all = (await this.asItself('GET', '/app/installations')) as {
			id: number;
			html_url: string;
			account: { login: string } | null;
			suspended_at: string | null;
		}[];
		const ours = all.find(
			({ account, suspended_at }) =>
				!suspended_at && account?.login.toLowerCase() === ORGANIZATION.toLowerCase()
		);
		if (!ours) return undefined;
		const { repositories, total_count: count } = (await this.ask(
			ours.id,
			'GET',
			'/installation/repositories?per_page=2'
		)) as { total_count: number; repositories: { full_name: string }[] };
		const [only] = repositories;
		if (!only) return undefined;
		if (count > 1) return 'several';
		return { installation: ours.id, project: only.full_name, manage: ours.html_url };
	}
}
