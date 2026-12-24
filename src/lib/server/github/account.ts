import { createHash } from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import type { LinkingCame } from '../../github.ts';
import { giveBackWritten } from '../brought.ts';
import type { Database } from '../db/index.ts';
import { githubAccount, issue } from '../db/schema.ts';
import { HourlyLimit } from '../limit.ts';
import { seal } from '../sealed.ts';
import {
	GITHUB,
	GitHubRefused,
	linkedAt,
	LINKED,
	say,
	type AppKeys,
	type GitHubApp
} from './app.ts';
import type { Means } from './connection.ts';
import type { Linking } from './state.ts';

// The GitHub account of someone (docs/SPEC.md, 8.2). They say on GitHub that it is theirs, and the hub
// asks which one it is. It gives back at once what GitHub let it do in their name, except for who
// answers reviews: a review is theirs, there too (pass.ts).

/** Each one asks GitHub something. */
export const linkings = new HourlyLimit(10);

/** GitHub's page that asks someone whether the hub may know who they are there. */
export function linkAt(
	{ site, madeUp }: Means,
	{ clientId }: Pick<AppKeys, 'clientId'>,
	{ state, verifier }: Linking,
	username: string
): string {
	// On a PC, nobody goes to GitHub: their account there has their name.
	if (madeUp) return `${LINKED}?${String(new URLSearchParams({ code: username, state }))}`;
	const asked = new URLSearchParams({
		client_id: clientId,
		redirect_uri: linkedAt(site),
		state,
		code_challenge: createHash('sha256').update(verifier).digest('base64url'),
		code_challenge_method: 'S256',
		// Someone with two accounts chooses.
		prompt: 'select_account'
	});
	return `https://${GITHUB}/login/oauth/authorize?${String(asked)}`;
}

interface Account {
	id: number;
	login: string;
}

/** What GitHub gives to act in someone's name, and until when it works. */
export interface Pass {
	token: string;
	until: number | undefined;
	/** What gives the next one, once. */
	next: string | undefined;
}

/** Asks for a pass, with what GitHub came back with or with the last pass. */
export async function askPass(
	{ out }: Pick<Means, 'out'>,
	{ clientId, clientSecret }: AppKeys,
	proof: Record<string, string>,
	now = Date.now()
): Promise<Pass> {
	const path = '/login/oauth/access_token';
	const given = (await say(out, {
		host: GITHUB,
		method: 'POST',
		path,
		body: { client_id: clientId, client_secret: clientSecret, ...proof }
	})) as { access_token?: string; expires_in?: number; refresh_token?: string; error?: string };
	// It says no with a good answer.
	if (!given.access_token) throw new GitHubRefused(400, path, given.error ?? 'nothing');
	return {
		token: given.access_token,
		until: given.expires_in && now + given.expires_in * 1000,
		next: given.refresh_token
	};
}

/** Gives back what GitHub let the hub do for them: it is no longer on their list of apps. */
export async function giveBack(
	{ out }: Pick<Means, 'out'>,
	{ clientId, clientSecret }: AppKeys,
	{ token }: Pass
): Promise<void> {
	const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
	await say(out, {
		method: 'DELETE',
		path: `/applications/${encodeURIComponent(clientId)}/grant`,
		body: { access_token: token },
		authorization: `Basic ${basic}`
	}).catch((reason: unknown) => {
		console.error('Giving back what GitHub let the hub do:', reason);
	});
}

interface Linked {
	/** The word GitHub came back with. It works once. */
	code: string;
	verifier: string;
	/** They answer reviews: the hub keeps what lets it write theirs. */
	reviews?: boolean;
}

/** Links the account someone said is theirs. One account is for one person. */
export async function linkAccount(
	db: Database,
	means: Means,
	keys: AppKeys,
	me: string,
	{ code, verifier, reviews = false }: Linked,
	now = new Date()
): Promise<LinkingCame> {
	const proof = { code, redirect_uri: linkedAt(means.site), code_verifier: verifier };
	const pass = await askPass(means, keys, proof, now.getTime());
	let came: LinkingCame = 'failed';
	try {
		const authorization = `Bearer ${pass.token}`;
		const account = (await say(means.out, {
			method: 'GET',
			path: '/user',
			authorization
		})) as Account;
		const kept = reviews ? seal(means.key, JSON.stringify(pass)) : null;
		came = await keepAccount(db, me, account, kept, now);
	} finally {
		if (!reviews || came !== 'linked') await giveBack(means, keys, pass);
	}
	return came;
}

function keepAccount(
	db: Database,
	me: string,
	{ id, login }: Account,
	keys: string | null,
	now: Date
): Promise<LinkingCame> {
	return db.transaction(async (step) => {
		const [other] = await step
			.select({ login: githubAccount.login })
			.from(githubAccount)
			.where(and(eq(githubAccount.githubId, id), ne(githubAccount.personId, me)));
		if (other) return 'taken';
		const [had] = await step
			.select({ id: githubAccount.githubId })
			.from(githubAccount)
			.where(eq(githubAccount.personId, me));
		// The same one again keeps what the hub knows of its pull requests.
		if (had?.id === id) {
			await step.update(githubAccount).set({ login, keys }).where(eq(githubAccount.personId, me));
		} else {
			await forgetAccount(step, me);
			const made = { personId: me, githubId: id, login, keys, createdAt: now };
			await step.insert(githubAccount).values({ ...made, readAt: now });
		}
		await giveBackWritten(step, me, id, now);
		return 'linked';
	});
}

/** The hub forgets it, and its pull requests. What it has on GitHub stays as it is there. */
export async function forgetAccount(db: Database, me: string): Promise<void> {
	await db.transaction(async (step) => {
		const [gone] = await step
			.delete(githubAccount)
			.where(eq(githubAccount.personId, me))
			.returning({ id: githubAccount.githubId });
		if (gone) await step.update(issue).set({ assignee: null }).where(eq(issue.assignee, gone.id));
	});
}

export async function readLogin(db: Database, me: string): Promise<string | undefined> {
	const [found] = await db
		.select({ login: githubAccount.login })
		.from(githubAccount)
		.where(eq(githubAccount.personId, me));
	return found?.login;
}

/** The name of a linked account today: GitHub wants the name, and people change it there. */
export async function nameNow(
	db: Database,
	app: GitHubApp,
	installation: number,
	githubId: number
): Promise<string | undefined> {
	const mine = eq(githubAccount.githubId, githubId);
	const [known] = await db.select({ login: githubAccount.login }).from(githubAccount).where(mine);
	if (!known) return undefined;
	const { login } = (await app.ask(installation, 'GET', `/user/${String(githubId)}`)) as Account;
	if (login !== known.login) await db.update(githubAccount).set({ login }).where(mine);
	return login;
}
