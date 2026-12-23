<script lang="ts">
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import type { SubmitFunction } from '$app/forms';
	import { taskAddress } from '#lib/address.ts';
	import Photo from '#lib/components/Photo.svelte';
	import PriorityLabel from '#lib/components/PriorityLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { TaskRow } from '#lib/tasks.ts';
	import MoveMenu from './MoveMenu.svelte';

	// A task on the board, or in the list. It says little: its title, one quiet line, who does it, and
	// at most one thing that stands out.
	interface Props {
		task: TaskRow;
		/** One line of the list. */
		wide?: boolean;
		me: string;
		send: SubmitFunction;
	}
	let { task, wide = false, me, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);
	const meta = $derived([
		...(task.epic ? [task.epic.title] : []),
		...task.labels,
		...(wide && task.comments > 0 ? [t.comments(task.comments)] : [])
	]);
	const over = $derived(task.column === 'done' || task.column === 'cancelled');
</script>

<article
	id="task-{task.id}"
	class:wide
	class:highlight={task.highlight && !over}
	class:over
	aria-labelledby="title-{task.id}"
>
	<h3 id="title-{task.id}">
		<!-- The link covers the whole card; what is to press stays above it. -->
		<a href={taskAddress(task.id)} draggable="false">{task.title}</a>
	</h3>
	{#if meta.length > 0}<p class="meta">{meta.join(' · ')}</p>{/if}
	{#if !over && (task.highlight || task.priority === 'urgent' || task.priority === 'high')}
		<div class="signal">
			{#if task.highlight}
				<span class="important">
					<IconHighlight size={16} aria-hidden="true" />{i18n.t.work.highlight.tag}
				</span>
			{:else}
				<PriorityLabel priority={task.priority} />
			{/if}
		</div>
	{/if}
	{#if task.holder}
		{@const { id, username, photo } = task.holder}
		<div class="holder" title={wide ? undefined : username}>
			<Photo {username} {photo} mine={id === me} small />
			<span class:read-out={!wide}>{username}</span>
		</div>
	{/if}
	<div class="menu"><MoveMenu {task} {send} /></div>
</article>

<style>
	article {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto 32px;
		grid-template-areas:
			'title title menu'
			'meta meta meta'
			'signal holder holder';
		align-items: center;
		padding: 12px 14px;
		border-radius: var(--radius-card);
		background: var(--surface);
		transition: background-color 0.12s;
	}

	article:hover {
		background: var(--surface-2);
	}

	/* What matters most, for the team only. */
	.highlight,
	.highlight:hover {
		box-shadow: inset 0 0 0 2px var(--highlight);
		background: var(--highlight-soft);
	}

	h3 {
		grid-area: title;
		font-size: 16px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	h3 a {
		color: var(--text);
	}

	.over h3 a {
		color: var(--text-2);
	}

	h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius-card);
	}

	article:hover h3 a {
		text-decoration: underline;
	}

	h3 a:focus-visible {
		outline: none;
	}

	h3 a:focus-visible::after {
		outline: 3px solid var(--focus);
		outline-offset: -3px;
	}

	.meta {
		grid-area: meta;
		margin-top: 2px;
		overflow: hidden;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* A target of 44 px that does not push the title away. */
	.menu {
		grid-area: menu;
		position: relative;
		align-self: start;
		margin: -11px -12px -11px 0;
	}

	.signal,
	.holder {
		min-height: 28px;
		display: flex;
		align-items: center;
		margin-top: 8px;
		font-size: 14px;
		line-height: 20px;
	}

	.signal {
		grid-area: signal;
	}

	.holder {
		grid-area: holder;
		justify-self: end;
		gap: 12px;
		overflow-wrap: anywhere;
	}

	.important {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--highlight);
		font-weight: 600;
	}

	.wide {
		padding: 14px 16px;
		background: transparent;
	}

	.wide:hover {
		background: var(--surface);
	}

	.wide .signal,
	.wide .holder {
		font-size: 15px;
		line-height: 22px;
	}

	@media (min-width: 901px) {
		.wide {
			grid-template-columns: minmax(0, 1fr) 150px 220px 44px;
			grid-template-areas: 'title signal holder menu' 'meta signal holder menu';
			column-gap: 16px;
		}

		.wide :is(.signal, .holder) {
			justify-self: start;
			margin-top: 0;
		}

		.wide .menu {
			align-self: center;
			margin: -8px -8px -8px 0;
		}
	}
</style>
