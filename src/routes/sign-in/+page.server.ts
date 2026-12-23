import { fail, redirect, type Cookies } from '@sveltejs/kit';
import { readPostAddress, readReason, readReturn } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import { loadMessages, type Locale } from '#lib/i18n/index.ts';
import { setFollow, setVote } from '#lib/server/board.ts';
import { browserCookie, sessionCookie } from '#lib/server/cookies.ts';
import { database } from '#lib/server/db/index.ts';
import { checkCode, readSentCode, sendCode } from '#lib/server/sign-in/codes.ts';
import { countryOf } from '#lib/server/sign-in/device.ts';
import { secondLife } from '#lib/server/sign-in/in-world.ts';
import { HourlyLimit } from '#lib/server/limit.ts';
import { newSecret } from '#lib/server/sign-in/secret.ts';
import { openSession, readSession } from '#lib/server/sign-in/sessions.ts';
import { readCode, readUsername } from '#lib/server/sign-in/username.ts';
import type { Actions, PageServerLoad } from './$types';

// Two steps on one address: the name, then the code. What tells them apart is the "ticket" this
// browser received with the code, so a reload stays at the same step.

const TICKET = { name: 'sign-in', path: '/sign-in' };
/** A little longer than a code and its lock, to be able to say that they are over. */
const TICKET_LASTS = 30 * 60;

/** Names looked up from one address. A code has its own limits: src/lib/server/sign-in/codes.ts. */
const lookUps = new HourlyLimit(20);

async function send(name: string, locale: Locale, address: string, cookies: Cookies) {
	const wait = import.meta.env.DEV ? undefined : lookUps.take(address);
	if (wait) return { why: 'too-many' as const, ...wait };
	const { signIn } = await loadMessages(locale);
	const code = import.meta.env.DEV
		? (await import('#lib/server/sign-in/pretend.ts')).PC_CODE
		: undefined;
	const asker = { address, browser: browserCookie.read(cookies) };
	const sent = await sendCode(await database(), await secondLife(), name, asker, signIn.message, {
		code
	});
	if ('why' in sent) return sent;
	cookies.set(TICKET.name, sent.ticket, { path: TICKET.path, maxAge: TICKET_LASTS });
	return undefined;
}

export const load: PageServerLoad = async ({ cookies, locals, url }) => {
	const to = readReturn(url.searchParams.get('to'), url.origin);
	if (locals.person) redirect(303, to);
	const ticket = cookies.get(TICKET.name);
	const sent = ticket ? await readSentCode(await database(), ticket) : undefined;
	return {
		to,
		why: readReason(url.searchParams.get('why')),
		sent: sent && {
			username: sent.username,
			state: sent.state,
			// Counted here: the clock of a PC can be wrong.
			since: Date.now() - sent.sentAt.getTime(),
			left: sent.until.getTime() - Date.now()
		}
	};
};

export const actions: Actions = {
	send: async ({ cookies, getClientAddress, locals, request }) => {
		const name = typed(await request.formData(), 'name').slice(0, 100);
		const read = readUsername(name);
		if ('why' in read) return fail(400, { name, ...read });
		const refused = await send(read.username, locals.locale, getClientAddress(), cookies);
		if (refused) return fail(400, { name, ...refused });
	},

	again: async ({ cookies, getClientAddress, locals }) => {
		const ticket = cookies.get(TICKET.name);
		const sent = ticket ? await readSentCode(await database(), ticket) : undefined;
		if (!sent) return fail(400, { name: '', why: 'over' as const });
		const refused = await send(sent.username, locals.locale, getClientAddress(), cookies);
		if (refused) return fail(400, { name: sent.username, ...refused });
		return { again: true };
	},

	change: ({ cookies }) => {
		cookies.delete(TICKET.name, { path: TICKET.path });
	},

	check: async ({ cookies, request, url }) => {
		const form = await request.formData();
		const code = readCode(typed(form, 'code'));
		if (!code) return fail(400, { why: 'short' as const });
		const db = await database();
		const checked = await checkCode(db, cookies.get(TICKET.name) ?? '', code);
		if ('why' in checked) return fail(400, checked);
		const role = import.meta.env.DEV
			? (await import('#lib/server/sign-in/pretend.ts')).roleOnPc(checked.avatar.username)
			: undefined;
		// One mark for a browser, whoever signs in there: many people have several avatars.
		const browser = browserCookie.read(cookies) ?? newSecret();
		const token = await openSession(db, checked.avatar, {
			role,
			browser,
			userAgent: request.headers.get('user-agent'),
			country: countryOf(typed(form, 'zone'))
		});
		sessionCookie.keep(cookies, token);
		browserCookie.keep(cookies, browser);
		cookies.delete(TICKET.name, { path: TICKET.path });

		const to = readReturn(url.searchParams.get('to'), url.origin);
		const why = readReason(url.searchParams.get('why'));
		if (why === 'comment') redirect(303, `${to}#comment`);
		const post = why && readPostAddress(to);
		const session = post && (await readSession(db, token));
		if (session) {
			// They pressed "Me too" or "Follow", and the page said that signing in is to do it.
			const answer = why === 'vote' ? setVote : setFollow;
			await answer(db, post.board, post.id, session.person.id, true);
		}
		redirect(303, to);
	}
};
