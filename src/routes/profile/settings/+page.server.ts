import { fail, redirect } from '@sveltejs/kit';
import { ASKS } from '#lib/address.ts';
import { HEAVIEST_PICTURE } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import type { SettingsAnswer } from '#lib/profile.ts';
import { can } from '#lib/roles.ts';
import { setChatNews } from '#lib/server/chat-news.ts';
import { LINKING_CAME, type MyGitHub } from '#lib/github.ts';
import { goodbyeCookie, sessionCookie } from '#lib/server/cookies.ts';
import { readTokens } from '#lib/server/api/tokens.ts';
import { database } from '#lib/server/db/index.ts';
import { readLogin } from '#lib/server/github/account.ts';
import { readConnection, readMeans } from '#lib/server/github/connection.ts';
import { readGivingBack, unlinkAccount } from '#lib/server/github/pass.ts';
import { signedIn } from '#lib/server/guard.ts';
import { makePhoto, putPhotoBack, setPhoto } from '#lib/server/photos.ts';
import { received } from '#lib/server/pictures.ts';
import { deleteAccount, setShowAdult } from '#lib/server/profile.ts';
import { closeOthers, readSession, readSessions } from '#lib/server/sign-in/sessions.ts';
import type { Person } from '#lib/server/sign-in/sessions.ts';
import { canHold } from '#lib/work.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const did = (answer: SettingsAnswer): SettingsAnswer => answer;
const refuse = (status: number, answer: SettingsAnswer) => fail(status, answer);

/** Without JavaScript, the page comes back with the answer: it shows them as they are now. */
async function readAgain({ cookies, locals, request }: RequestEvent) {
	const token = sessionCookie.read(cookies) ?? '';
	const userAgent = request.headers.get('user-agent');
	locals.person = (await readSession(await database(), token, new Date(), userAgent))?.person;
}

/** Once a founder connected the hub to GitHub. */
async function readGitHub(person: Person, params: URLSearchParams): Promise<MyGitHub | undefined> {
	const [db, means] = await Promise.all([database(), readMeans()]);
	const login = await readLogin(db, person.id);
	const mayLink = means && (await readConnection(db, means));
	const came = LINKING_CAME.find((one) => one === params.get('github'));
	if (!login && !mayLink) return undefined;
	return { login, came, holds: canHold(person.role), reviews: can(person, 'answer-reviews') };
}

export const load: PageServerLoad = async (event) => {
	const person = signedIn(event);
	const { id, chatNews } = person;
	const { cookies, url } = event;
	return {
		chatNews,
		github: await readGitHub(person, url.searchParams),
		agents: (await readTokens(await database(), id)).length,
		devices: await readSessions(await database(), id, sessionCookie.read(cookies) ?? ''),
		all: url.searchParams.get('devices') === 'all',
		ask: ASKS.find((one) => one === url.searchParams.get('ask')),
		now: new Date()
	};
};

export const actions: Actions = {
	photo: async (event) => {
		const { id, blocked } = signedIn(event);
		if (blocked) return refuse(403, { why: 'blocked' });
		const file = (await event.request.formData()).get('photo');
		if (!(file instanceof File) || file.size === 0) {
			return refuse(400, { why: 'picture', name: '' });
		}
		const wait = received.take(id);
		if (wait) return refuse(429, { why: 'too-many', ...wait });
		const made =
			file.size <= HEAVIEST_PICTURE
				? await makePhoto(new Uint8Array(await file.arrayBuffer()))
				: undefined;
		if (!made) return refuse(400, { why: 'picture', name: file.name.slice(0, 80) });
		const before = await setPhoto(await database(), id, made);
		await readAgain(event);
		return did({ did: 'photo', before });
	},

	removePhoto: async (event) => {
		const { id } = signedIn(event);
		const before = await setPhoto(await database(), id, null);
		await readAgain(event);
		return did({ did: 'no-photo', before });
	},

	photoBack: async (event) => {
		const { id, blocked } = signedIn(event);
		if (blocked) return refuse(403, { why: 'blocked' });
		const before = typed(await event.request.formData(), 'before');
		const found =
			(before === '' || UUID.test(before)) &&
			(await putPhotoBack(await database(), id, before || null));
		if (!found) return refuse(409, { why: 'photo-gone' });
		await readAgain(event);
		return did({ did: 'photo-back' });
	},

	adult: async (event) => {
		const { id } = signedIn(event);
		const wanted = typed(await event.request.formData(), 'wanted') === 'yes';
		await setShowAdult(await database(), id, wanted);
		await readAgain(event);
	},

	chatNews: async (event) => {
		const { id } = signedIn(event);
		const wanted = typed(await event.request.formData(), 'wanted') === 'yes';
		await setChatNews(await database(), id, wanted);
		await readAgain(event);
	},

	signOut: async (event) => {
		const { id } = signedIn(event);
		const device = typed(await event.request.formData(), 'device');
		const [closed] = UUID.test(device)
			? await closeOthers(await database(), id, sessionCookie.read(event.cookies) ?? '', device)
			: [];
		// Signed out from elsewhere a moment ago: it is what they wanted.
		return closed && did({ did: 'signed-out', device: closed });
	},

	signOutOthers: async (event) => {
		const { id } = signedIn(event);
		await closeOthers(await database(), id, sessionCookie.read(event.cookies) ?? '');
		return did({ did: 'others' });
	},

	unlink: async (event) => {
		const { id } = signedIn(event);
		await unlinkAccount(await database(), await readMeans(), id);
		return did({ did: 'unlinked' });
	},

	delete: async (event) => {
		const { id } = signedIn(event);
		const db = await database();
		const giveBack = await readGivingBack(db, await readMeans(), id);
		if (!(await deleteAccount(db, id))) return refuse(409, { why: 'only-founder' });
		await giveBack();
		sessionCookie.forget(event.cookies);
		goodbyeCookie.keep(event.cookies);
		redirect(303, '/goodbye');
	}
};
