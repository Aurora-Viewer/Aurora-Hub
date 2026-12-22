import { ORIGIN, SITE, WAY_OUT } from '$app/env/private';
import { eq, inArray } from 'drizzle-orm';
import type { GitHubState } from '../../github.ts';
import { keepChange } from '../activity.ts';
import type { Database } from '../db/index.ts';
import { githubAccount, setting } from '../db/schema.ts';
import { hubKey, keepSecret, readSecret } from '../sealed.ts';
import { throughFiles, type WayOut } from '../way-out.ts';
import {
	chooseProjectAt,
	GitHubApp,
	GitHubRefused,
	makeAppAt,
	manifestOf,
	takeApp,
	type AppKeys,
	type Place
} from './app.ts';

// The app of the hub on GitHub: made, installed in one project, and taken away. The keys and the
// project are in the table of the settings, the keys locked.

const KEYS = 'github-app';
const PLACE = 'github-place';

/** What the hub needs to reach GitHub: a way out, and a key to lock what GitHub gives. */
export interface Means {
	out: WayOut;
	key: Buffer;
	/** The address of the hub. */
	site: string;
	isTest: boolean;
	/** On a PC, the button does not lead to GitHub. */
	madeUp?: boolean;
}

/** Nothing on a server that was not installed again since: docs/SERVER.md. */
export async function readMeans(): Promise<Means | undefined> {
	const key = await hubKey();
	if (!key || !ORIGIN) return undefined;
	if (import.meta.env.DEV) {
		const { pretendGitHub } = await import('./pretend.ts');
		return { out: pretendGitHub, key, site: ORIGIN, isTest: SITE === 'test', madeUp: true };
	}
	if (!WAY_OUT) return undefined;
	return { out: throughFiles(WAY_OUT), key, site: ORIGIN, isTest: SITE === 'test' };
}

export interface Connection {
	app: GitHubApp;
	keys: AppKeys;
	place: Place | undefined;
}

/** Where the hub makes its issues. Nothing until a founder connected GitHub. */
export async function readPlace(db: Database): Promise<Place | undefined> {
	const [kept] = await db
		.select({ value: setting.value })
		.from(setting)
		.where(eq(setting.name, PLACE));
	return kept && (JSON.parse(kept.value) as Place);
}

// The app keeps its pass of an hour between two calls.
let open: { sealedBy: string; app: GitHubApp; keys: AppKeys } | undefined;

/** The app, once a founder made it. */
export async function readConnection(
	db: Database,
	{ out, key }: Means
): Promise<Connection | undefined> {
	const kept = await readSecret(db, key, KEYS);
	if (!kept) return undefined;
	if (open?.sealedBy !== kept) {
		const keys = JSON.parse(kept) as AppKeys;
		open = { sealedBy: kept, app: new GitHubApp(out, keys), keys };
	}
	return { app: open.app, keys: open.keys, place: await readPlace(db) };
}

/** GitHub came back with a word for the app that was just made. */
export async function keepApp(db: Database, { out, key }: Means, word: string): Promise<AppKeys> {
	const keys = await takeApp(out, word);
	await db.delete(setting).where(eq(setting.name, PLACE));
	await keepSecret(db, key, KEYS, JSON.stringify(keys));
	return keys;
}

/**
 * Asks GitHub which project the app was installed in, and keeps it. "by" is the founder who chose it;
 * nobody when GitHub says that it changed.
 */
export async function findPlace(
	db: Database,
	connection: Connection,
	by: { id: string } | undefined,
	now = new Date()
): Promise<Place | 'several' | undefined> {
	const found = await connection.app.findPlace();
	const place = found === 'several' ? undefined : found;
	const [before, after] = [connection.place?.project ?? '', place?.project ?? ''];
	await db.transaction(async (step) => {
		if (place) {
			const next = { value: JSON.stringify(place), updatedAt: now };
			await step
				.insert(setting)
				.values({ name: PLACE, ...next })
				.onConflictDoUpdate({ target: setting.name, set: next });
		} else await step.delete(setting).where(eq(setting.name, PLACE));
		if (before !== after) await keepChange(step, by, { what: 'github', before, after }, now);
	});
	return found;
}

/** Forgets the app. It stays on GitHub until a founder removes it there. */
export async function disconnect(
	db: Database,
	by: { id: string },
	now = new Date()
): Promise<void> {
	await db.transaction(async (step) => {
		const before = (await readPlace(step))?.project ?? '';
		await step.delete(setting).where(inArray(setting.name, [KEYS, PLACE]));
		// What GitHub let this app do in the name of people is of no use to the next one.
		await step.update(githubAccount).set({ keys: null });
		if (before) await keepChange(step, by, { what: 'github', before, after: '' }, now);
	});
}

// Whether GitHub answered the last time, and when it last did. There is one hub at a time.
const health: { last: Date | null; answers: boolean } = { last: null, answers: true };

/** Asks something of GitHub, and remembers whether it answered. */
export async function listened<T>(asked: Promise<T>): Promise<T> {
	try {
		const answer = await asked;
		health.last = new Date();
		health.answers = true;
		return answer;
	} catch (reason) {
		// "No" is an answer, unless it does not know the app any more.
		health.answers = reason instanceof GitHubRefused && reason.status !== 401;
		throw reason;
	}
}

/** What Settings shows. "state" is the word GitHub has to come back with. */
export async function readState(
	db: Database,
	means: Means | undefined,
	state: string
): Promise<GitHubState> {
	if (!means) return { is: 'unreachable' };
	const connection = await readConnection(db, means);
	if (!connection) {
		return {
			is: 'none',
			form: means.madeUp
				? { method: 'GET', action: '/settings/github/made', fields: { code: 'made-up', state } }
				: {
						method: 'POST',
						action: makeAppAt(state),
						fields: { manifest: JSON.stringify(manifestOf(means.site, means.isTest)) }
					}
		};
	}
	const { place, keys } = connection;
	if (!place) {
		const choose = means.madeUp ? '/settings/github/chosen' : chooseProjectAt(keys.slug);
		return { is: 'no-project', choose };
	}
	return { is: 'connected', project: place.project, manage: place.manage, ...health };
}
