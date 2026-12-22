import { createHash } from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import type { LinkingCame } from '../../github.ts';
import type { Database } from '../db/index.ts';
import { githubAccount, issue } from '../db/schema.ts';
import { HourlyLimit } from '../limit.ts';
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

// The GitHub account of someone (docs/SPEC.md, 8.2). They say on GitHub that it is theirs, the hub asks
// which one it is, and gives back at once what GitHub let it do in their name.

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

/** Which account it is, for the word GitHub came back with. It works once. */
async function whose(
	{ out, site }: Means,
	{ clientId, clientSecret }: AppKeys,
	code: string,
	verifier: string
): Promise<Account> {
	const path = '/login/oauth/access_token';
	const given = (await say(out, {
		host: GITHUB,
		method: 'POST',
		path,
		body: {
			client_id: clientId,
			client_secret: clientSecret,
			code,
			redirect_uri: linkedAt(site),
			code_verifier: verifier
		}
	})) as { access_token?: string; error?: string };
	const pass = given.access_token;
	// It says no with a good answer.
	if (!pass) throw new GitHubRefused(400, path, given.error ?? 'nothing');
	try {
		const authorization = `Bearer ${pass}`;
		return (await say(out, { method: 'GET', path: '/user', authorization })) as Account;
	} finally {
		// The hub never needs it again, and it is no longer on their list of apps.
		const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
		await say(out, {
			method: 'DELETE',
			path: `/applications/${encodeURIComponent(clientId)}/grant`,
			body: { access_token: pass },
			authorization: `Basic ${basic}`
		}).catch((reason: unknown) => {
			console.error('Giving back what GitHub let the hub do:', reason);
		});
	}
}

/** Links the account someone said is theirs. One account is for one person. */
export async function linkAccount(
	db: Database,
	means: Means,
	keys: AppKeys,
	me: string,
	{ code, verifier }: { code: string; verifier: string },
	now = new Date()
): Promise<LinkingCame> {
	const { id, login } = await whose(means, keys, code, verifier);
	return db.transaction(async (step) => {
		const [other] = await step
			.select({ login: githubAccount.login })
			.from(githubAccount)
			.where(and(eq(githubAccount.githubId, id), ne(githubAccount.personId, me)));
		if (other) return 'taken';
		await unlinkAccount(step, me);
		await step.insert(githubAccount).values({ personId: me, githubId: id, login, createdAt: now });
		return 'linked';
	});
}

/** The hub forgets it. The issues it has on GitHub stay as they are there. */
export async function unlinkAccount(db: Database, me: string): Promise<void> {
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
