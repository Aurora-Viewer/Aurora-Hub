<script lang="ts">
	import IconChevron from '@tabler/icons-svelte/icons/chevron-right';
	import ByAi from '#lib/components/ByAi.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import { COMMON, type OpenCrash } from '#lib/crashes.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import CrashCharts from './CrashCharts.svelte';

	// What the reports of one group say.
	let { open, now }: { open: OpenCrash; now: Date } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.crashes);
	const common = $derived(
		COMMON.map((what) => ({
			what,
			// What the group goes by already says it.
			shares: open.common[what].filter(({ name }) => !open.keys.includes(name))
		})).filter(({ shares }) => shares.length > 0)
	);
</script>

<div class="group">
	{#if open.says}
		<div>
			<p>{open.says}</p>
			<p class="by"><ByAi /></p>
		</div>
	{/if}

	<CrashCharts charts={open.charts} level={4} />

	<section aria-labelledby="shared-title">
		<h4 id="shared-title">{t.shared}</h4>
		<dl>
			<dt>{t.groupedBy}</dt>
			<dd class="keys">
				{#each open.keys as key (key)}<code>{key}</code>{/each}
				{#if !open.whole}<p class="hint">{t.unsure}</p>{/if}
			</dd>
			{#each common as { what, shares } (what)}
				<dt>{t.common[what]}</dt>
				<dd class="shares">
					{#each shares as { name, percent } (name)}<span>{t.share(name, percent)}</span>{/each}
				</dd>
			{/each}
		</dl>
	</section>

	<section aria-labelledby="newest-title">
		<h4 id="newest-title">{t.newest}</h4>
		{#each open.newest as { id, at, version, system, card, stack, details } (id)}
			<details>
				<summary>
					<IconChevron size={20} aria-hidden="true" />
					<MetaLine>
						<time datetime={at.toISOString()}>{i18n.t.ago(at, now)}</time>
						<span>{version}</span>
						{#if card}<span>{card}</span>{/if}
						{#if system}<span>{system}</span>{/if}
					</MetaLine>
				</summary>
				<div class="report">
					{#if stack}
						<h5>{t.stack}</h5>
						<!-- It can be wider than the page: the keyboard scrolls it too. -->
						<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
						<pre tabindex="0">{stack}</pre>
						<h5>{t.details}</h5>
					{/if}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre tabindex="0">{details}</pre>
				</div>
			</details>
		{:else}
			<p class="hint">{t.erased}</p>
		{/each}
	</section>
</div>

<style>
	.group {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 32px;
	}

	.by {
		font-size: 14px;
		line-height: 20px;
	}

	h4 {
		margin: 0 0 8px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: 8px 24px;
		margin: 0;
		font-size: 15px;
		line-height: 22px;
	}

	dt {
		color: var(--text-3);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.keys {
		display: flex;
		flex-direction: column;
	}

	.shares {
		display: flex;
		flex-wrap: wrap;
		gap: 0 20px;
	}

	code,
	pre {
		font-family: ui-monospace, 'Cascadia Mono', Consolas, Menlo, monospace;
		font-size: 14px;
		line-height: 22px;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	summary {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		margin-inline: -8px;
		padding: 8px;
		border-radius: var(--radius);
		cursor: pointer;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary:hover {
		background: var(--surface-2);
	}

	summary > :global(svg) {
		color: var(--text-2);
		transition: transform 0.12s;
	}

	details[open] > summary > :global(svg) {
		transform: rotate(90deg);
	}

	.report {
		padding: 4px 0 16px 28px;
	}

	h5 {
		margin: 0 0 4px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		font-weight: 600;
	}

	pre {
		max-height: 420px;
		margin: 0;
		padding: 12px 14px;
		border-radius: var(--radius);
		background: var(--field);
		overflow: auto;
	}

	pre + h5 {
		margin-top: 16px;
	}

	@media (max-width: 700px) {
		dl {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}

		dd:not(:last-child) {
			margin-bottom: 12px;
		}

		.report {
			padding-left: 0;
		}
	}
</style>
