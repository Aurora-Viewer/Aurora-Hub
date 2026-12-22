<script lang="ts">
	import { page } from '$app/state';
	import { membersAddress, rolesAddress } from '#lib/address.ts';
	import Tabs from '#lib/components/Tabs.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.members);
	const all = $derived(Object.values(data.people).reduce((sum, count) => sum + count, 0));
</script>

<h1>{i18n.t.teamPages.members}</h1>
<Tabs
	label={i18n.t.teamPages.members}
	tabs={[
		{ name: t.list, address: membersAddress(), count: all, here: page.route.id === '/members' },
		{ name: t.roles, address: rolesAddress(), here: page.route.id === '/members/roles' }
	]}
/>

{@render children()}
