import { fail, redirect } from '@sveltejs/kit';
import { backFromLinking, readPull } from '#lib/address.ts';
import { BELL } from '#lib/bell.ts';
import { typed } from '#lib/form.ts';
import type { AskAnswer } from '#lib/pulls.ts';
import { database } from '#lib/server/db/index.ts';
import { readLogin } from '#lib/server/github/account.ts';
import { signedIn } from '#lib/server/guard.ts';
import { askReview, cancelReview, readMyPulls } from '#lib/server/reviews.ts';
import { readStop } from '#lib/server/settings.ts';
import { readWritten } from '#lib/writing/written.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id } = signedIn(event);
	// Where each one stands moves without them: an open page follows, like the bell.
	event.depends(BELL);
	const db = await database();
	const [pulls, login] = await Promise.all([readMyPulls(db, id), readLogin(db, id)]);
	// They link it in their settings first.
	if (!login) redirect(303, backFromLinking());
	const asked = readPull(event.url.searchParams);
	const pull =
		pulls.find(({ number }) => number === asked) ?? pulls.find(({ state }) => state === 'open');
	return {
		login,
		pull: pull && {
			...pull,
			words: pull.review?.text ? readWritten(pull.review.text) : undefined
		},
		others: pulls.filter((one) => one !== pull),
		now: new Date()
	};
};

const readNumber = (form: FormData) => Number(typed(form, 'number')) || 0;
const answer = (came: AskAnswer) =>
	'why' in came ? fail(came.why === 'long' ? 400 : 409, came) : came;

export const actions: Actions = {
	ask: async (event) => {
		const person = signedIn(event);
		const form = await event.request.formData();
		const db = await database();
		const number = readNumber(form);
		const stopped = await readStop(db, person);
		if (stopped) return answer({ why: stopped, number });
		return answer(await askReview(db, person.id, number, typed(form, 'text')));
	},

	cancel: async (event) => {
		const { id } = signedIn(event);
		const form = await event.request.formData();
		return answer(await cancelReview(await database(), id, readNumber(form)));
	}
};
