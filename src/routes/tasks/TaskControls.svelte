<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import IconBoard from '@tabler/icons-svelte/icons/layout-kanban';
	import IconList from '@tabler/icons-svelte/icons/list';
	import { tasksAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { COLUMNS, readColumn, type EpicName, type TaskSearch } from '#lib/tasks.ts';
	import AddLine from './AddLine.svelte';
	import FindLine from './FindLine.svelte';

	// One line over the tasks: what adds one, what finds some, and how they are shown.
	interface Props {
		search: TaskSearch;
		menu: {
			others: { id: string; username: string }[];
			labels: { id: number; name: string }[];
			epics: EpicName[];
		};
		/** Adds a task. */
		send: SubmitFunction;
	}
	let { search, menu, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);

	/** One column is a list. Without it, the page is as it was before. */
	const address = (text: string, only: string) =>
		tasksAddress({
			text,
			only,
			view: readColumn(only) || !readColumn(search.only) ? search.view : 'board'
		});

	const views = $derived([
		{
			view: 'board' as const,
			name: t.board,
			icon: IconBoard,
			only: readColumn(search.only) ? '' : search.only
		},
		{ view: 'list' as const, name: t.list, icon: IconList, only: search.only }
	]);
</script>

<div class="controls">
	<div class="add">
		<AddLine id="new-task" label={t.add} example={t.example} button={t.send} {send} />
	</div>

	<FindLine {search} label={t.search} example={t.searchExample} menu={t.only} {address}>
		<option value="">{t.all}</option>
		<optgroup label={t.who}>
			<option value="me">{t.mine}</option>
			<option value="nobody">{t.nobody}</option>
			{#each menu.others as { id, username } (id)}
				<option value="who-{id}">{username}</option>
			{/each}
		</optgroup>
		<optgroup label={t.column}>
			{#each COLUMNS as column (column)}
				<option value={column}>{t.columns[column]}</option>
			{/each}
		</optgroup>
		{#if menu.epics.length > 0}
			<optgroup label={t.epic}>
				{#each menu.epics as { id, title } (id)}
					<option value="epic-{id}">{title}</option>
				{/each}
			</optgroup>
		{/if}
		<optgroup label={i18n.t.labels.title}>
			{#each menu.labels as { id, name } (id)}
				<option value="label-{id}">{name}</option>
			{/each}
		</optgroup>
		{#snippet more()}
			{#if search.view === 'list'}<input type="hidden" name="view" value="list" />{/if}
		{/snippet}
	</FindLine>

	<div class="views" role="group" aria-label={t.view}>
		{#each views as { view, name, icon: Icon, only } (view)}
			<a
				href={tasksAddress({ text: search.text, only, view })}
				aria-label={name}
				title={name}
				aria-current={search.view === view ? 'true' : undefined}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				<Icon size={20} aria-hidden="true" />
			</a>
		{/each}
	</div>
</div>

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.add {
		flex: 1 1 340px;
	}

	.views {
		display: flex;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
	}

	.views a {
		width: 46px;
		height: 46px;
		display: grid;
		place-items: center;
		border-radius: calc(var(--radius) - 1px);
		color: var(--text-3);
	}

	.views a:hover {
		color: var(--text);
	}

	.views a[aria-current] {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	/* The two forms share the lines of a phone. */
	@media (max-width: 700px) {
		.controls {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.add {
			grid-column: 1 / -1;
		}
	}
</style>
