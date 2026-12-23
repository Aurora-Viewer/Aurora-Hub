import { error, fail, redirect } from '@sveltejs/kit';
import { readNumbers, readPosting, type Posting } from '#lib/address.ts';
import { saysEnough } from '#lib/ai.ts';
import { boardOf } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import { loadMessages } from '#lib/i18n/index.ts';
import { hasAi, readAiMeans } from '#lib/server/ai/connection.ts';
import { addSame, findSame, knownSame } from '#lib/server/ai/same.ts';
import { database, type Database } from '#lib/server/db/index.ts';
import { can } from '#lib/roles.ts';
import { signedIn } from '#lib/server/guard.ts';
import { HourlyLimit } from '#lib/server/limit.ts';
import { readHold } from '#lib/server/moderation.ts';
import { readPictures } from '#lib/server/pictures.ts';
import { readStop, readSettings } from '#lib/server/settings.ts';
import { SETTINGS } from '#lib/settings.ts';
import { addPost, everything, joinPost, readDetails } from '#lib/server/posting.ts';
import { findSimilar } from '#lib/server/similar.ts';
import { readFailed } from '#lib/server/tests.ts';
import type { Person } from '#lib/server/sign-in/sessions.ts';
import type { Actions, PageServerLoad } from './$types';

// Report a problem or suggest an idea, in two steps on one address (docs/SPEC.md, 5.2): the title,
// with the posts that look like it, then the details.

/** Posts one person writes. */
const written = new HourlyLimit(SETTINGS['posts-an-hour'].usual);
/** Someone waits for their post to go. The AI that takes longer than this is not waited for. */
const LAST_LOOK = 12_000;
/** Moderators and up have no limit. */
async function take(db: Database, person: Person) {
	if (can(person, 'moderation')) return undefined;
	return written.take(person.id, Date.now(), (await readSettings(db))['posts-an-hour']);
}

export const load: PageServerLoad = async (event) => {
	const person = signedIn(event, 'post');
	const posting = readPosting(event.url.searchParams);
	const db = await database();
	const same = knownSame({ ...posting, locale: event.locals.locale });
	const [byWords, hold, ai, failed, stopped] = await Promise.all([
		findSimilar(db, posting, person.id),
		readHold(db, person.id),
		hasAi(db),
		posting.kind === 'problem' && posting.test ? readFailed(db, posting.test, person) : undefined,
		readStop(db, person)
	]);
	const similar = await addSame(db, byWords, same, posting.not, person.id);
	// One that says the same thing is asked about before the second step. With their vote on it, there
	// is only something to ask once they have written more.
	const asked = posting.step === 2 ? similar.find((one) => one.very && !one.voted) : undefined;
	return {
		hold,
		posting,
		similar,
		asked,
		/** What the second step starts from: the steps of a test that failed. */
		failed,
		// The page asks the AI by itself, a moment later.
		look: ai && !stopped && !same && posting.step === 1 && saysEnough(posting.title),
		step: posting.step === 2 && posting.title !== '' && !asked ? (2 as const) : (1 as const),
		untitled: posting.step === 2 && posting.title === ''
	};
};

/** What the second step sent, or why it is not enough. */
async function read(request: Request, { kind, title }: Posting) {
	const form = await request.formData();
	const sent = {
		body: typed(form, 'body'),
		steps: typed(form, 'steps'),
		viewer: typed(form, 'viewer'),
		why: typed(form, 'why')
	};
	const different = form
		.getAll('different')
		.flatMap((one) => readNumbers(typeof one === 'string' ? one : ''));
	const refuse = <T extends object>(status: number, reason: T) =>
		fail(status, { sent, different, ...reason });
	const details = readDetails(form, kind);
	if ('field' in details) return { refused: refuse(400, { wrong: details }) };
	return { form, details, different, refuse, title };
}

export const actions: Actions = {
	create: async (event) => {
		const person = signedIn(event, 'post');
		const posting = readPosting(event.url.searchParams);
		if (!posting.title) redirect(303, event.url.pathname);
		const sent = await read(event.request, posting);
		if ('refused' in sent) return sent.refused;
		const { form, details, different, refuse } = sent;

		// The title may say little, and the text the same as another post.
		const db = await database();
		const stopped = await readStop(db, person);
		if (stopped) return refuse(403, { stopped });
		const { held, full } = await readHold(db, person.id);
		if (full) return refuse(429, { full });
		const not = [...posting.not, ...different];
		const text = everything(details);
		let similar = await findSimilar(db, { ...posting, text, not }, person.id);
		if (!similar.some((one) => one.very)) {
			const writing = { ...posting, text, locale: event.locals.locale };
			const found = await findSame(db, await readAiMeans(), person.id, writing, LAST_LOOK);
			similar = await addSame(db, similar, found, not, person.id);
		}
		const very = similar.find((one) => one.very);
		if (very) return refuse(409, { same: very });

		const pictures = await readPictures(form, person.id);
		if ('why' in pictures) {
			if (pictures.why === 'too-many') return refuse(429, { wait: pictures });
			return refuse(400, { pictures });
		}
		const wait = await take(db, person);
		if (wait) return refuse(429, { wait });
		const written = { ...posting, ...details };
		// What the AI said of it, of all they wrote or of the title alone, is not asked again.
		const { locale } = event.locals;
		const same = knownSame({ ...posting, text, locale }) ?? knownSame({ ...posting, locale });
		const id = await addPost(db, person.id, written, pictures.added, { held, same });
		redirect(303, `/${boardOf(posting.kind)}/${String(id)}`);
	},

	same: async (event) => {
		const person = signedIn(event, 'post');
		const sent = await read(event.request, readPosting(event.url.searchParams));
		if ('refused' in sent) return sent.refused;
		const { form, details, refuse } = sent;
		const stopped = await readStop(await database(), person);
		if (stopped) return refuse(403, { stopped });
		const pictures = await readPictures(form, person.id);
		if ('why' in pictures) {
			if (pictures.why === 'too-many') return refuse(429, { wait: pictures });
			return refuse(400, { pictures });
		}
		const [id = 0] = readNumbers(typed(form, 'same'));
		const db = await database();
		const wait = await take(db, person);
		if (wait) return refuse(429, { wait });

		const messages = await loadMessages(event.locals.locale);
		for (const board of ['problems', 'ideas'] as const) {
			if (await joinPost(db, board, id, person.id, details, pictures.added, messages)) {
				redirect(303, `/${board}/${String(id)}`);
			}
		}
		error(404, 'No such post');
	}
};
