import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { KEY_FILE } from '$app/env/private';
import type { Database } from './db/index.ts';
import { setting } from './db/schema.ts';

// The secrets the hub has to use again, like the key of its GitHub app. A fingerprint is not enough
// for those: they are locked with a key that is on the server and never in the database, so that a
// backup alone opens none of them.

const KIND = 'aes-256-gcm';
const START = 12;
const SEAL = 16;

/** Locks a secret. The same one never looks twice the same. */
export function seal(key: Buffer, secret: string): string {
	const start = randomBytes(START);
	const lock = createCipheriv(KIND, key, start);
	const locked = Buffer.concat([lock.update(secret, 'utf8'), lock.final()]);
	return Buffer.concat([start, lock.getAuthTag(), locked]).toString('base64');
}

/** Opens it again. Nothing with another key, or when it was changed. */
export function unseal(key: Buffer, sealed: string): string | undefined {
	const all = Buffer.from(sealed, 'base64');
	try {
		const lock = createDecipheriv(KIND, key, all.subarray(0, START), { authTagLength: SEAL });
		lock.setAuthTag(all.subarray(START, START + SEAL));
		return lock.update(all.subarray(START + SEAL), undefined, 'utf8') + lock.final('utf8');
	} catch {
		return undefined;
	}
}

let read: Promise<Buffer | undefined> | undefined;

/** The key of this server. Nothing where there is none: the hub then keeps no secret. */
export function hubKey(): Promise<Buffer | undefined> {
	return (read ??= (async () => {
		const typed = KEY_FILE
			? await readFile(KEY_FILE, 'utf8')
			: import.meta.env.DEV
				? 'on a PC, everything is made up'
				: '';
		return typed.trim() ? createHash('sha256').update(typed.trim()).digest() : undefined;
	})());
}

/** Keeps a secret under a name of its own. */
export async function keepSecret(
	db: Database,
	key: Buffer,
	name: string,
	secret: string
): Promise<void> {
	const next = { value: seal(key, secret), updatedAt: new Date() };
	await db
		.insert(setting)
		.values({ name, ...next })
		.onConflictDoUpdate({ target: setting.name, set: next });
}

export async function readSecret(
	db: Database,
	key: Buffer,
	name: string
): Promise<string | undefined> {
	const [kept] = await db
		.select({ value: setting.value })
		.from(setting)
		.where(eq(setting.name, name));
	return kept && unseal(key, kept.value);
}
