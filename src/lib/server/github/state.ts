import type { RequestEvent } from '@sveltejs/kit';
import { sessionCookie } from '../cookies.ts';
import { fingerprint } from '../sign-in/secret.ts';

// What makes a way to GitHub and back the one of this browser. It comes from the session, so there is
// nothing to keep meanwhile.

type Browser = Pick<RequestEvent, 'cookies'>;

const from = (what: string, { cookies }: Browser) =>
	fingerprint(`${what} ${sessionCookie.read(cookies) ?? ''}`);

/**
 * The word GitHub has to come back with, so that nobody can send a founder here with an app of
 * their own.
 */
export const wordOf = (event: Browser): string => from('github', event);

/** The page they left from, and come back to. */
export const LINKS_FROM = ['settings', 'reviews'] as const;
export type LinksFrom = (typeof LINKS_FROM)[number];

/** The same, for someone who links their account. */
export interface Linking {
	state: string;
	/** What only the hub can say, once back: it gave GitHub its fingerprint on the way there. */
	verifier: string;
}

export const linkingOf = (event: Browser, page: LinksFrom): Linking => ({
	state: from(`github account, ${page}`, event),
	verifier: from('github proof', event)
});
