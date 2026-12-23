<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { epicAddress, taskAddress } from '#lib/address.ts';
	import ColumnLabel from '#lib/components/ColumnLabel.svelte';
	import EpicMenu from '#lib/components/EpicMenu.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PostPlan } from '#lib/tasks.ts';

	// The epic a post is in, and the tasks that are for it. For whoever manages tasks: the server sends
	// it to nobody else.
	let { plan, send }: { plan: PostPlan; send: SubmitFunction } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);
	const { tasks, epic, epics } = $derived(plan);
</script>

{#if epic || epics.length > 0}
	<div class="epic">
		{#if epics.length > 0}
			{#if epic}<a id="post-epic" href={epicAddress(epic.id)}>{t.epic}</a>
			{:else}<span id="post-epic">{t.epic}</span>{/if}
			<EpicMenu {epic} {epics} labelledby="post-epic" {send} />
		{:else if epic}
			<span>{t.epic}</span>
			<a href={epicAddress(epic.id)}>{epic.title}</a>
		{/if}
	</div>
{/if}
{#if tasks.length > 0}
	<section aria-labelledby="post-tasks">
		<h3 id="post-tasks">{t.ofPost}</h3>
		<ul>
			{#each tasks as { id, title, column } (id)}
				<li>
					<a href={taskAddress(id)}>{title}</a>
					<ColumnLabel {column} />
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.epic,
	section {
		padding-top: 12px;
		border-top: 1px solid var(--divider);
		font-size: 15px;
		line-height: 22px;
	}

	.epic {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 16px;
	}

	.epic a {
		overflow-wrap: anywhere;
	}

	.epic span,
	h3 {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	ul {
		display: grid;
		gap: 10px;
		margin-top: 8px;
	}

	li {
		display: flex;
		flex-direction: column;
	}

	li a {
		width: fit-content;
		max-width: 100%;
		color: var(--text);
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
