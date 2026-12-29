<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { epicAddress, taskAddress } from '#lib/address.ts';
	import ColumnLabel from '#lib/components/ColumnLabel.svelte';
	import EpicMenu from '#lib/components/EpicMenu.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PostPlan } from '#lib/tasks.ts';

	// The epic a post is in, and the tasks that are for it, among its facts. For whoever manages tasks:
	// the server sends it to nobody else.
	let { plan, send }: { plan: PostPlan; send: SubmitFunction } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);
	const { tasks, epic, epics } = $derived(plan);
</script>

{#if epics.length > 0}
	<div class="fact">
		{#if epic}<a id="post-epic" href={epicAddress(epic.id)}>{t.epic}</a>
		{:else}<span id="post-epic">{t.epic}</span>{/if}
		<EpicMenu {epic} {epics} labelledby="post-epic" {send} plain />
	</div>
{:else if epic}
	<div class="fact">
		<span>{t.epic}</span>
		<a class="title" href={epicAddress(epic.id)}>{epic.title}</a>
	</div>
{/if}
{#if tasks.length > 0}
	<section class="fact" aria-labelledby="post-tasks">
		<h3 id="post-tasks">{t.ofPost}</h3>
		<ul>
			{#each tasks as { id, title, column } (id)}
				<li>
					<a class="title" href={taskAddress(id)}>{title}</a>
					<ColumnLabel {column} />
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	h3 {
		font-size: 15px;
		line-height: 22px;
		font-weight: 400;
	}

	ul {
		display: grid;
		gap: 10px;
	}

	li {
		display: flex;
		flex-direction: column;
	}

	.title {
		width: fit-content;
		max-width: 100%;
		color: var(--text);
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
