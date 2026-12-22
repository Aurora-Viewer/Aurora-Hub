import type { RequestEvent } from '@sveltejs/kit';
import { sessionCookie } from '../cookies.ts';
import { fingerprint } from '../sign-in/secret.ts';

/**
 * The word GitHub has to come back with, so that nobody can send a founder here with an app of
 * their own. It comes from the session, which only this browser has.
 */
export function wordOf({ cookies }: Pick<RequestEvent, 'cookies'>): string {
	return fingerprint(`github ${sessionCookie.read(cookies) ?? ''}`);
}
