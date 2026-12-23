<script lang="ts">
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import { resolve } from '$app/paths';
	import { agentsAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	// What an agent can do, one line each. Made from the list the server works with.
	let { data }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.agents);
	const groups = $derived([
		{ id: 'read', title: t.tools.read, tools: data.tools.filter((one) => !one.writes) },
		{ id: 'write', title: t.tools.write, tools: data.tools.filter((one) => one.writes) }
	]);
</script>

<svelte:head>
	<title>{t.toTools} · {i18n.t.siteName}</title>
</svelte:head>

<a class="text-link back" href={agentsAddress()}>
	<IconBack size={20} aria-hidden="true" />{t.title}
</a>
<h1>{t.toTools}</h1>
<p class="intro">
	{t.tools.intro}
	<a href={resolve('/api/v1/[...path]', { path: '' })} data-sveltekit-reload>{t.tools.whole}</a>
</p>

<div class="columns">
	{#each groups as { id, title, tools } (id)}
		<section aria-labelledby="{id}-title">
			<h2 id="{id}-title">{title}</h2>
			<ul>
				{#each tools as one (one.name)}
					<li>
						<details name="tool">
							<summary>
								<span class="names">
									<strong lang="en">{one.title}</strong>
									<code>{one.name}</code>
								</span>
								<IconChevron size={20} aria-hidden="true" />
							</summary>
							<div class="inside">
								<p lang="en">{one.about}</p>
								<h3>{t.tools.takes}</h3>
								{#if one.takes.length > 0}
									<dl>
										{#each one.takes as take (take.name)}
											<div>
												<dt>
													<code>{take.name}</code>
													{#if take.needed}<span>{t.tools.needed}</span>{/if}
												</dt>
												<dd lang="en">{take.about}</dd>
											</div>
										{/each}
									</dl>
								{:else}
									<p>{t.tools.nothing}</p>
								{/if}
								<h3>{t.tools.script}</h3>
								<p><code>{one.method} {one.path}</code></p>
							</div>
						</details>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.back {
		margin-top: -16px;
	}

	.intro {
		margin-top: 8px;
		color: var(--text-2);
	}

	.columns {
		display: flex;
		flex-direction: column;
		gap: 48px;
		margin-top: 32px;
	}

	ul {
		margin-top: 8px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		min-height: 52px;
		padding-block: 12px;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary > :global(svg) {
		color: var(--text-3);
		transition: rotate 0.12s;
	}

	[open] summary > :global(svg) {
		rotate: 180deg;
	}

	.names {
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 12px;
	}

	strong {
		font-weight: 600;
	}

	code {
		color: var(--text-3);
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
		font-size: 15px;
		overflow-wrap: anywhere;
	}

	.inside {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-bottom: 24px;
		color: var(--text-2);
	}

	h3 {
		margin-top: 8px;
		color: var(--text);
		font-size: 16px;
		line-height: 24px;
	}

	dl {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin: 0;
	}

	dt {
		display: flex;
		flex-wrap: wrap;
		gap: 0 10px;
	}

	dt code {
		color: var(--text);
	}

	dt span {
		color: var(--text-3);
		font-size: 15px;
		line-height: 24px;
	}

	dd {
		margin: 0;
		font-size: 16px;
		line-height: 24px;
	}

	@media (min-width: 1000px) {
		.columns {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 64px;
			align-items: start;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		summary > :global(svg) {
			transition: none;
		}
	}
</style>
