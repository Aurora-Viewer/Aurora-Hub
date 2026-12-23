<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { getI18n } from '#lib/i18n/context.ts';

	// The pages of one place, each with an address of its own.
	interface Props {
		label: string;
		tabs: { name: string; address: ResolvedPathname; count?: number | undefined; here: boolean }[];
	}
	let { label, tabs }: Props = $props();
	const i18n = getI18n();
</script>

<nav aria-label={label}>
	{#each tabs as { name, address, count, here } (name)}
		<a href={address} aria-current={here ? 'page' : undefined} data-sveltekit-reset="false">
			{name}
			{#if count !== undefined}<span>{i18n.t.count(count)}</span>{/if}
		</a>
	{/each}
</nav>

<style>
	nav {
		display: flex;
		gap: 8px;
		margin-block: 32px 24px;
		border-bottom: 1px solid var(--divider);
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 52px;
		margin-bottom: -1px;
		padding: 3px 16px 0;
		border-bottom: 3px solid transparent;
		color: var(--text-2);
		font-weight: 600;
		white-space: nowrap;
	}

	a:hover {
		color: var(--text);
		text-decoration: none;
	}

	a[aria-current] {
		border-bottom-color: var(--violet);
		color: var(--text);
	}

	a span {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	@media (max-width: 700px) {
		nav {
			gap: 0;
			margin-top: 24px;
			/* Long words do not make the page wider. */
			overflow: auto hidden;
			scrollbar-width: none;
		}

		a {
			margin-bottom: 0;
			padding-inline: 12px;
			outline-offset: -3px;
		}

		a:first-child {
			padding-left: 0;
		}
	}
</style>
