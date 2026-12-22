<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { getI18n } from '#lib/i18n/context.ts';
	import ByAi from './ByAi.svelte';

	// For the team, in the line of facts of a post in another language: its words, or what they say in
	// English. It is in the address, so that it works without JavaScript too.
	interface Props {
		/** The same page, with the other one. */
		href: ResolvedPathname;
		reading: boolean;
	}
	let { href, reading }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.looks);
</script>

{#if reading}<ByAi says={t.translated} />{/if}
<a {href} data-sveltekit-reset="false" data-sveltekit-replacestate>
	{reading ? t.original : t.english}
</a>

<style>
	/* As high as any other target, on a line that is not. */
	a::after {
		content: '';
		position: absolute;
		inset: -12px 0 -12px 16px;
	}
</style>
