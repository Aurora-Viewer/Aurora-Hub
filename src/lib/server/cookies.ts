import { dev } from '$app/env';
import type { Cookies } from '@sveltejs/kit';
import { readZone, TEAM_ZONE, ZONE_COOKIE } from '../days.ts';
import { BROWSER_LASTS } from './sign-in/browsers.ts';
import { SESSION_LASTS } from './sign-in/sessions.ts';

// "__Host-" makes browsers refuse a cookie that another site of the same domain would have set.
// They ask for https then, which a PC does not have.
const SESSION = dev ? 'session' : '__Host-session';

/** A random value only: who it stands for is in the database. SvelteKit hides it from scripts. */
export const sessionCookie = {
	read: (cookies: Cookies) => cookies.get(SESSION),
	keep: (cookies: Cookies, token: string) =>
		cookies.set(SESSION, token, { path: '/', maxAge: SESSION_LASTS / 1000 }),
	forget: (cookies: Cookies) => cookies.delete(SESSION, { path: '/' })
};

/** The mark of a browser where someone signed in. It opens nothing, and only this page gets it. */
export const browserCookie = {
	read: (cookies: Cookies) => cookies.get('browser'),
	keep: (cookies: Cookies, browser: string) =>
		cookies.set('browser', browser, { path: '/sign-in', maxAge: BROWSER_LASTS / 1000 })
};

/** An account was just deleted: the page that says so shows for a minute. */
export const goodbyeCookie = {
	read: (cookies: Cookies) => cookies.get('goodbye') === '1',
	keep: (cookies: Cookies) => cookies.set('goodbye', '1', { path: '/goodbye', maxAge: 60 })
};

/** The time zone of a browser, that its first page says. Until then, and without scripts, the team's. */
export function readTheirZone(cookies: Cookies): { zone: string; known: boolean } {
	const zone = readZone(cookies.get(ZONE_COOKIE));
	return { zone: zone ?? TEAM_ZONE, known: zone !== undefined };
}
