<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { TeamPage, Waiting } from './team-pages.ts';

	// The team's pages, with how much waits on each: in the header's menu, and in the phone's.
	let { pages, waiting }: { pages: TeamPage[]; waiting: Waiting } = $props();
	const i18n = getI18n();
</script>

<ul>
	{#each pages as { name, address, icon: Icon } (name)}
		{@const count = waiting[name] ?? 0}
		<li>
			<a href={resolve(address)} aria-current={page.route.id === address ? 'page' : undefined}>
				<Icon size={20} aria-hidden="true" />{i18n.t.teamPages[name]}
				{#if count > 0}
					<span class="count" aria-hidden="true">{count > 99 ? '99+' : count}</span>
					<span class="read-out">{i18n.t.moderation.waiting(count)}</span>
				{/if}
			</a>
		</li>
	{/each}
</ul>

<style>
	a {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding-inline: 12px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	a:hover {
		background: var(--surface-2);
		color: var(--text);
		text-decoration: none;
	}

	a[aria-current] {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.count {
		min-width: 24px;
		margin-left: auto;
		padding-inline: 7px;
		border-radius: 999px;
		background: var(--warn);
		color: var(--bg);
		font-size: 14px;
		line-height: 24px;
		font-weight: 700;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
</style>
