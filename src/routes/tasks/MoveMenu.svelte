<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import ColumnLabel from '#lib/components/ColumnLabel.svelte';
	import MoreMenu from '#lib/components/MoreMenu.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { COLUMNS, type TaskRow } from '#lib/tasks.ts';

	// What puts a task in another column.
	interface Props {
		task: Pick<TaskRow, 'id' | 'title' | 'column'>;
		send: SubmitFunction;
	}
	let { task, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);

	const others = $derived(COLUMNS.filter((column) => column !== task.column));
</script>

<MoreMenu label={t.move(task.title)} title={t.moveTo}>
	{#snippet children(close: () => void)}
		<form
			method="POST"
			action="?/move"
			use:enhance={(input) => {
				close();
				return send(input);
			}}
		>
			<p id="move-{task.id}">{t.moveTo}</p>
			<input type="hidden" name="task" value={task.id} />
			<input type="hidden" name="from" value={task.column} />
			<div role="group" aria-labelledby="move-{task.id}">
				{#each others as column (column)}
					<button name="to" value={column}><ColumnLabel {column} /></button>
				{/each}
			</div>
		</form>
	{/snippet}
</MoreMenu>

<style>
	p {
		padding: 4px 12px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	button {
		width: 100%;
		display: flex;
		align-items: center;
		min-height: 44px;
		padding-inline: 12px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		font-size: 16px;
		cursor: pointer;
	}

	button:hover {
		background: var(--surface-2);
	}
</style>
