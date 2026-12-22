import { timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/index.ts';
import { setting } from '../db/schema.ts';
import type { Avatar } from './relay.ts';
import { fingerprint } from './secret.ts';

// What the object "Aurora Hub Login" sends: in-world/aurora-hub-login.lsl.

/** The fingerprint of its key: server/login-key.sh makes the key and shows it once. */
export const OBJECT_KEY = 'login-object-key';

export interface ObjectCall {
	key: string;
	answers: { id: string; avatar: Avatar | null }[];
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const NOBODY = /^[0-]*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What the object says of the account, when it does. Anything odd is as if it said nothing. */
function readAccount({ born, paid }: Record<string, unknown>): Partial<Avatar> {
	return {
		...(typeof born === 'string' && DAY.test(born) && !Number.isNaN(Date.parse(born)) && { born }),
		...((paid === '0' || paid === '1') && { paymentInfo: paid === '1' })
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

/** Reads a call, or nothing when it is not one. */
export function readCall(body: unknown): ObjectCall | undefined {
	if (!isRecord(body) || typeof body.key !== 'string' || !Array.isArray(body.answers)) {
		return undefined;
	}
	const answers: ObjectCall['answers'] = [];
	for (const answer of body.answers as unknown[]) {
		if (!isRecord(answer)) return undefined;
		const { id, avatar, username } = answer;
		if (typeof id !== 'string' || typeof avatar !== 'string' || typeof username !== 'string') {
			return undefined;
		}
		if (NOBODY.test(avatar)) answers.push({ id, avatar: null });
		else if (UUID.test(avatar) && /^[a-z0-9.]{1,63}$/i.test(username)) {
			const name = username.toLowerCase().replace(/\.resident$/, '');
			answers.push({ id, avatar: { key: avatar, username: name, ...readAccount(answer) } });
		} else return undefined;
	}
	return { key: body.key, answers };
}

export async function isLoginObject(db: Database, key: string): Promise<boolean> {
	const [kept] = await db
		.select({ value: setting.value })
		.from(setting)
		.where(eq(setting.name, OBJECT_KEY));
	const given = Buffer.from(fingerprint(key));
	const known = Buffer.from(kept?.value ?? '');
	return given.length === known.length && timingSafeEqual(given, known);
}
