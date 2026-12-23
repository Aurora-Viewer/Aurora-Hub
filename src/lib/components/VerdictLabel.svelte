<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Verdict } from '#lib/tests.ts';
	import { VERDICT_LOOKS } from './looks.ts';

	// What someone said of a test, like the status of a post: StatusLabel.svelte.
	let { verdict }: { verdict: Verdict } = $props();
	const i18n = getI18n();
	const look = $derived(VERDICT_LOOKS[verdict]);
	const Icon = $derived(look.icon);
</script>

<span style:color={look.color}>
	<Icon size={18} aria-hidden="true" />{i18n.t.tests.verdicts[verdict]}
</span>

<style>
	span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 600;
	}
</style>
