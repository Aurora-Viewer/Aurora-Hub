<script lang="ts">
	import { page } from '$app/state';
	import { settingsAddress } from '#lib/address.ts';
	import Tabs from '#lib/components/Tabs.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.settings);
	const activity = $derived(page.route.id === '/settings/activity');
</script>

<h1>{i18n.t.teamPages.settings}</h1>
<Tabs
	label={i18n.t.teamPages.settings}
	tabs={[
		{ name: t.general, address: settingsAddress('general'), here: !activity },
		{ name: t.activity, address: settingsAddress('activity'), here: activity }
	]}
/>

{@render children()}
