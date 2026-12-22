import { loadMessages } from '#lib/i18n/index.ts';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ data }) => ({
	locale: data.locale,
	messages: await loadMessages(data.locale)
});
