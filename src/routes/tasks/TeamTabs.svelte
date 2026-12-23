<script lang="ts">
	import { epicsAddress, tasksAddress } from '#lib/address.ts';
	import Tabs from '#lib/components/Tabs.svelte';
	import { getI18n } from '#lib/i18n/context.ts';

	// The team's own list of work, and the epics that group it.
	let { here }: { here: 'tasks' | 'epics' } = $props();
	const i18n = getI18n();
	const name = $derived(i18n.t.teamPages.tasks);
</script>

<h1>{name}</h1>
<Tabs
	label={name}
	tabs={[
		{ name: i18n.t.tasks.tasks, address: tasksAddress(), here: here === 'tasks' },
		{ name: i18n.t.tasks.epics, address: epicsAddress(), here: here === 'epics' }
	]}
/>
