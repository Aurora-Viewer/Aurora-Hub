import { fail } from '@sveltejs/kit';
import { typed } from '#lib/form.ts';
import { readMemberSearch, readRole, type MemberAnswer } from '#lib/members.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { readMembers, setRole } from '#lib/server/members.ts';
import type { Actions, PageServerLoad } from './$types';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const say = (answer: MemberAnswer): MemberAnswer => answer;
const refuse = (status: number, answer: MemberAnswer) => fail(status, answer);

export const load: PageServerLoad = async (event) => {
	const { id: me } = allowed(event, 'members');
	const search = readMemberSearch(event.url.searchParams);
	return { me, search, ...(await readMembers(await database(), search)) };
};

export const actions: Actions = {
	role: async (event) => {
		const founder = allowed(event, 'members');
		const form = await event.request.formData();
		const id = typed(form, 'id');
		const wanted = readRole(typed(form, 'to'));
		if (!UUID.test(id) || !wanted) return refuse(400, { why: 'failed' });
		// Nobody takes it back here, so it is asked a second time.
		if (wanted === 'founder' && typed(form, 'sure') !== 'yes') return say({ ask: id });
		const done = await setRole(await database(), founder, id, wanted);
		if ('why' in done) return refuse(409, { why: done.why, id });
		return say({ ...done, undone: typed(form, 'undo') === 'yes' });
	}
};
