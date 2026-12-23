import { fail } from '@sveltejs/kit';
import { readPull } from '#lib/address.ts';
import { BELL } from '#lib/bell.ts';
import { typed } from '#lib/form.ts';
import { LINKING_CAME } from '#lib/github.ts';
import { REVIEWS } from '#lib/pulls.ts';
import { database } from '#lib/server/db/index.ts';
import { readMeans } from '#lib/server/github/connection.ts';
import { hasPass } from '#lib/server/github/pass.ts';
import { hurry } from '#lib/server/github/watch.ts';
import { allowed } from '#lib/server/guard.ts';
import { answerReview, mayDecide, readReviews } from '#lib/server/reviews.ts';
import { readWritten } from '#lib/writing/written.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'answer-reviews');
	const db = await database();
	const [{ waiting, answered }, linked] = await Promise.all([
		readReviews(db, person.id),
		hasPass(db, person.id)
	]);
	const { searchParams } = event.url;
	const asked = readPull(searchParams);
	const pull =
		waiting.find(({ number }) => number === asked) ??
		// The oldest one that they can say yes to.
		waiting.find((one) => !one.mine && mayDecide(person, one)) ??
		waiting[0];
	// Nothing waits: the next one shows by itself. One that they answer stays as it is.
	if (!pull) event.depends(BELL);
	return {
		pull: pull && {
			...pull,
			decides: mayDecide(person, pull),
			words: pull.review?.text ? readWritten(pull.review.text) : undefined
		},
		others: waiting.filter((one) => one !== pull),
		count: waiting.length,
		answered,
		linked,
		came: LINKING_CAME.find((one) => one === searchParams.get('github')),
		now: new Date()
	};
};

export const actions: Actions = {
	default: async (event) => {
		const person = allowed(event, 'answer-reviews');
		const form = await event.request.formData();
		const what = REVIEWS.find((one) => one === typed(form, 'what')) ?? 'comment';
		const answer = {
			number: Number(typed(form, 'number')) || 0,
			what,
			text: typed(form, 'text'),
			head: typed(form, 'head'),
			isRead: form.has('read')
		};
		const came = await answerReview(await database(), await readMeans(), person, answer);
		if ('why' in came) return fail(came.why === 'changed' ? 409 : 400, came);
		hurry();
		return came;
	}
};
