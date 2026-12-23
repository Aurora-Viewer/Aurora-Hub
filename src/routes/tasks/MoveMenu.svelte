<script lang="ts">
	import IconMore from '@tabler/icons-svelte/icons/dots';
	import { enhance, type SubmitFunction } from '$app/forms';
	import ColumnLabel from '#lib/components/ColumnLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { COLUMNS, type TaskRow } from '#lib/tasks.ts';

	// What puts a task in another column. It opens without JavaScript too; with it, Escape and a press
	// elsewhere close it.
	interface Props {
		task: Pick<TaskRow, 'id' | 'title' | 'column'>;
		send: SubmitFunction;
	}
	let { task, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);

	let open = $state(false);
	let whole = $state<HTMLDetailsElement>();
	let face = $state<HTMLElement>();
	const others = $derived(COLUMNS.filter((column) => column !== task.column));

	/** The browser says that it is open a moment after it is: a quick Escape does not wait for that. */
	function closeOnEscape({ key }: KeyboardEvent) {
		if (key !== 'Escape' || !whole?.open) return;
		whole.open = false;
		face?.focus();
	}

	$effect(() => {
		if (!open) return;
		const closeElsewhere = ({ target }: Event) => {
			if (target instanceof Node && !whole?.contains(target)) open = false;
		};
		addEventListener('pointerdown', closeElsewhere);
		addEventListener('focusin', closeElsewhere);
		addEventListener('keydown', closeOnEscape);
		return () => {
			removeEventListener('pointerdown', closeElsewhere);
			removeEventListener('focusin', closeElsewhere);
			removeEventListener('keydown', closeOnEscape);
		};
	});

	const move: SubmitFunction = (input) => {
		open = false;
		return send(input);
	};
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<details bind:this={whole} bind:open onkeydown={closeOnEscape}>
	<summary bind:this={face} aria-label={t.move(task.title)} title={t.moveTo}>
		<IconMore size={20} aria-hidden="true" />
	</summary>
	<form method="POST" action="?/move" use:enhance={move}>
		<p id="move-{task.id}">{t.moveTo}</p>
		<input type="hidden" name="task" value={task.id} />
		<input type="hidden" name="from" value={task.column} />
		<div role="group" aria-labelledby="move-{task.id}">
			{#each others as column (column)}
				<button name="to" value={column}><ColumnLabel {column} /></button>
			{/each}
		</div>
	</form>
</details>

<style>
	details {
		position: relative;
	}

	summary {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		color: var(--text-3);
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary:hover,
	details[open] summary {
		background: var(--surface-2);
		color: var(--text);
	}

	form {
		position: absolute;
		top: 100%;
		right: 0;
		z-index: 2;
		width: 220px;
		padding: 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
		background: var(--surface);
	}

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
