<script lang="ts">
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconTeam from '@tabler/icons-svelte/icons/shield-check';
	import { getI18n } from '#lib/i18n/context.ts';
	import Popup from './Popup.svelte';
	import type { TeamPage, Waiting } from './team-pages.ts';
	import TeamLinks from './TeamLinks.svelte';

	// The team's pages, in one menu of the header.
	let { pages, waiting, here }: { pages: TeamPage[]; waiting: Waiting; here: boolean } = $props();
	const i18n = getI18n();
	const some = $derived(Object.values(waiting).some((count) => count > 0));
</script>

<Popup id="team-menu" width={280} side="left" hover>
	{#snippet face()}
		<span class="face" class:here>
			<IconTeam size={20} aria-hidden="true" />{i18n.t.header.team}
			{#if some}
				<span class="dot" aria-hidden="true"></span>
				<span class="read-out">{i18n.t.header.waiting}</span>
			{/if}
			<IconDown size={18} aria-hidden="true" />
		</span>
	{/snippet}
	<TeamLinks {pages} {waiting} />
</Popup>

<style>
	/* It looks like the tabs beside it. */
	.face {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding-left: 12px;
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	.here {
		color: var(--violet-text);
	}

	.dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--warn);
	}
</style>
