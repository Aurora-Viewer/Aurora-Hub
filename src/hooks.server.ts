import { ORIGIN, SITE } from '$app/env/private';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { LOCALE_COOKIE, pickLocale } from '#lib/i18n/index.ts';
import { startLooks } from '#lib/server/ai/looks.ts';
import { startChatNews } from '#lib/server/chat-news.ts';
import { sessionCookie } from '#lib/server/cookies.ts';
import { database } from '#lib/server/db/index.ts';
import { startErasing } from '#lib/server/erase.ts';
import { startFreezes } from '#lib/server/freeze-week.ts';
import { startGitHub } from '#lib/server/github/watch.ts';
import { checkPictures } from '#lib/server/pictures.ts';
import { secondLife } from '#lib/server/sign-in/in-world.ts';
import { keepLocale, readSession } from '#lib/server/sign-in/sessions.ts';
import { isSmall } from '#lib/server/size.ts';

// The hub does not start on a database it cannot open or bring up to date, nor where it cannot read
// pictures: the server then keeps the version it had.
export const init: ServerInit = async () => {
	const [db, world] = await Promise.all([database(), secondLife(), checkPictures()]);
	if (ORIGIN) startChatNews(db, world, ORIGIN);
	startGitHub(db);
	startLooks(db);
	startFreezes(db);
	startErasing(db);
};

/**
 * The login object, GitHub and the agents: they say who they are first, and what they send is measured
 * there.
 */
const READ_THEIR_SIZE = /^\/(?:in-world$|github$|mcp$|api\/)/;

export const handle: Handle = async ({ event, resolve }) => {
	const locale = pickLocale(
		event.cookies.get(LOCALE_COOKIE),
		event.request.headers.get('accept-language')
	);
	event.locals.locale = locale;

	const token = sessionCookie.read(event.cookies);
	const userAgent = event.request.headers.get('user-agent');
	const session = token
		? await readSession(await database(), token, new Date(), userAgent)
		: undefined;
	event.locals.person = session?.person;
	if (session && session.locale !== locale) {
		await keepLocale(await database(), session.person.id, locale);
	}
	if (token && !session) sessionCookie.forget(event.cookies);
	else if (token && session?.longer) sessionCookie.keep(event.cookies, token);

	if (!session && !isSmall(event.request) && !READ_THEIR_SIZE.test(event.url.pathname)) {
		return new Response('Too large', { status: 413 });
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%lang%', locale),
		// The font of every page, so that the text does not change shape while it loads.
		preload: (file) =>
			file.type === 'font'
				? file.filename.endsWith('inter-latin-wght-normal.woff2')
				: file.type === 'js' || file.type === 'css'
	});
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	// What one person sees is never kept for another, nor is their cookie.
	const kept = response.headers.get('cache-control');
	if (!kept || (kept.startsWith('public') && response.headers.has('set-cookie'))) {
		response.headers.set('cache-control', 'private, no-cache');
	}
	if (SITE === 'test') response.headers.set('x-robots-tag', 'noindex, nofollow');
	return response;
};
