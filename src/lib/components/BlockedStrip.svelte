<script lang="ts">
	import IconBlocked from '@tabler/icons-svelte/icons/lock';
	import { page } from '$app/state';
	import { contactAddress } from '#lib/address.ts';
	import type { Blocked } from '#lib/blocks.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import Strip from './Strip.svelte';

	// Until when this person only reads, and why (docs/SPEC.md, section 7.1). On every page of theirs:
	// they are told nowhere else, and the way to answer is beside it.
	interface Props {
		blocked: Blocked;
		/** A maintenance keeps them from writing to the team too. */
		noRequests: boolean;
		now: Date;
	}
	let { blocked, noRequests, now }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blocks);
	const why = $derived.by(() => {
		const { fault, words } = blocked;
		// "Something else" says nothing beside their words.
		return fault === 'other' && words ? words : t.why(i18n.t.reporting.faults[fault], words);
	});
	const until = $derived(blocked.until && i18n.t.day(blocked.until, now));
</script>

<Strip title={t.title} icon={IconBlocked} words={t.strip(until, why)}>
	{#snippet link()}
		{#if !noRequests && page.route.id !== '/contact'}
			<a href={contactAddress()}>{i18n.t.contact.title}</a>
		{/if}
	{/snippet}
</Strip>
