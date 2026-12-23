import { loadMessages } from '#lib/i18n/index.ts';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ data }) => ({
	locale: data.locale,
	testSite: data.testSite,
	maintenance: data.maintenance,
	readOnly: data.readOnly,
	noRequests: data.noRequests,
	blocked: data.blocked,
	person: data.person,
	bell: data.bell,
	waiting: data.waiting,
	gitHub: data.gitHub,
	bench: data.bench,
	freeze: data.freeze,
	backups: data.backups,
	at: data.at,
	hours: data.hours,
	next: data.next,
	messages: await loadMessages(data.locale)
});
