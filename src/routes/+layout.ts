import { loadMessages } from '#lib/i18n/index.ts';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ data }) => ({
	locale: data.locale,
	testSite: data.testSite,
	person: data.person,
	bell: data.bell,
	messages: await loadMessages(data.locale)
});
