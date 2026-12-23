<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { postAddress, taskAddress } from '#lib/address.ts';
	import ColumnLabel from '#lib/components/ColumnLabel.svelte';
	import HolderMenu from '#lib/components/HolderMenu.svelte';
	import { KIND_ICONS } from '#lib/components/looks.ts';
	import Photo from '#lib/components/Photo.svelte';
	import PriorityLabel from '#lib/components/PriorityLabel.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import TakeButton from '#lib/components/TakeButton.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { fieldOf, thingOf, type WorkAnswer, type Worker, type WorkRow } from '#lib/work.ts';

	// One post or task, who works on it, and what gives it to someone else.
	interface Props {
		row: WorkRow;
		me: string;
		/** For who gives work. */
		workers: Worker[] | undefined;
		mayTake: boolean;
		/** What the last button did, when it was about this one. */
		answer: WorkAnswer | undefined;
		send: SubmitFunction;
	}
	let { row, me, workers, mayTake, answer, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.work);
	const Icon = $derived(KIND_ICONS[row.kind]);
	const about = $derived(thingOf(row));
	const field = $derived(fieldOf(about));
	const rowId = $derived(`${field.name}-${String(field.id)}`);
	const titleId = $derived(`${rowId}-title`);
	const mine = $derived(row.holder?.id === me);
	const said = $derived.by(() => {
		if (!answer || 'why' in answer) return undefined;
		const { done } = answer;
		return done ? t.did[done.what](done.username ?? '') : i18n.t.teamHalf.did.undone;
	});
	const why = $derived(answer && 'why' in answer ? answer.why : undefined);
</script>

<article id={rowId} class:highlight={row.highlight} aria-labelledby={titleId}>
	<span class="kind"><Icon size={20} aria-hidden="true" /></span>
	<div class="text">
		<h3 id={titleId}>
			<!-- The link covers the whole row; what is to press stays above it. -->
			<a href={row.kind === 'task' ? taskAddress(row.id) : postAddress(row)}>{row.title}</a>
		</h3>
		{#if row.highlight}
			<p class="important">
				<IconHighlight size={16} aria-hidden="true" />
				<span><strong>{t.highlight.tag}</strong> {row.highlight.why}</span>
			</p>
		{/if}
	</div>
	<div class="status">
		{#if row.kind === 'task'}<ColumnLabel column={row.column} />{:else}<StatusLabel
				post={row}
			/>{/if}
	</div>
	<div class="issue">
		{#if row.kind === 'task'}
			<PriorityLabel priority={row.priority} />
		{/if}
		{#if row.issue}
			<a href={row.issue.address} target="_blank" rel="external noopener">
				<IconGitHub size={16} aria-hidden="true" />#{row.issue.number}
			</a>
		{/if}
	</div>
	<div class="holder">
		{#if workers}
			<HolderMenu
				{about}
				holder={row.holder?.id}
				{workers}
				label={t.whoOn(row.title)}
				action="?/assign"
				{send}
			/>
		{:else if mine || (!row.holder && mayTake)}
			<TakeButton {about} {mine} describedby={titleId} action="?/assign" {send} />
		{:else if row.holder}
			<p>
				<Photo username={row.holder.username} photo={row.holder.photo} />{row.holder.username}
			</p>
		{:else}
			<p class="nobody">{t.free}</p>
		{/if}
	</div>
	<div class="under">
		<div class="result" role="status">
			{#if said}
				<p><IconDone size={20} aria-hidden="true" />{said}</p>
				{#if answer && 'done' in answer && answer.done}
					<form method="POST" action="?/undo" use:enhance={send}>
						<input type="hidden" name={field.name} value={field.id} />
						<input type="hidden" name="work" value={answer.done.id} />
						<button class="text-link undo">{i18n.t.teamHalf.undo}</button>
					</form>
				{/if}
			{/if}
		</div>
		{#if why}
			<p class="result wrong" role="alert">
				<IconAlert size={20} aria-hidden="true" />{why === 'changed'
					? t.changed
					: i18n.t.teamHalf[why]}
			</p>
		{/if}
	</div>
</article>

<style>
	article {
		position: relative;
		display: grid;
		grid-template-columns: 20px minmax(0, 1fr) 190px 80px 260px;
		align-items: center;
		gap: 0 16px;
		padding: 12px 16px;
		border-radius: var(--radius-card);
		transition: background-color 0.12s;
	}

	article:hover {
		background: var(--surface);
	}

	/* What matters most, for the team only. */
	.highlight,
	.highlight:hover {
		box-shadow: inset 0 0 0 2px var(--highlight);
		background: var(--highlight-soft);
	}

	.kind {
		display: grid;
		color: var(--text-3);
	}

	.text {
		padding-block: 8px;
	}

	h3 {
		font-size: 17px;
		line-height: 24px;
		overflow-wrap: anywhere;
	}

	h3 a {
		color: var(--text);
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

	.important {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.important > :global(svg) {
		margin-top: 3px;
	}

	.important > :global(svg),
	.important strong {
		color: var(--highlight);
	}

	.status,
	.issue {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		font-size: 15px;
		line-height: 22px;
	}

	.issue a {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.holder,
	.result form {
		position: relative;
	}

	.holder p {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
		font-size: 16px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.holder .nobody {
		color: var(--text-3);
		font-size: 15px;
	}

	/* Its icon starts where the names start. */
	.holder :global(.text-link) {
		margin-left: -8px;
	}

	.under {
		grid-column: 2 / -1;
	}

	.result form {
		margin-left: -4px;
	}

	@media (max-width: 1000px) {
		article {
			grid-template-columns: 20px auto minmax(0, 1fr);
			gap: 0 12px;
		}

		/* Beside the first line of the title. */
		.kind {
			align-self: start;
			margin-top: 6px;
		}

		.text {
			grid-column: 2 / -1;
			padding-block: 4px;
		}

		.status {
			grid-column: 2;
		}

		.holder,
		.under {
			grid-column: 2 / -1;
		}

		.holder:not(:empty) {
			margin-top: 10px;
		}
	}
</style>
