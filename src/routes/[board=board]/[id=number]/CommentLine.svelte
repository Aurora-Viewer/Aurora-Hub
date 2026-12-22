<script lang="ts">
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import IconHelp from '@tabler/icons-svelte/icons/help-circle';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconThumb from '@tabler/icons-svelte/icons/thumb-up';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import logo from '#lib/assets/aurora-logo.svg';
	import type { Answer, CommentRow } from '#lib/board.ts';
	import Pictures from '#lib/components/Pictures.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { stay } from '#lib/stay.ts';
	import CommentBox from './CommentBox.svelte';

	interface Props {
		comment: CommentRow;
		/** It is the team's question. */
		asked?: boolean;
		/** Whoever reads this can say that this answer helps. */
		judge?: boolean;
		now: Date;
		ondone: (answer: Answer | undefined) => void;
	}
	let { comment, asked = false, judge = false, now, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.comments);

	let whole = $state<HTMLDivElement>();
	let editing = $state(false);

	/** The button that was pressed is gone: the one that takes its place gets the focus. */
	async function focusOn(what: string) {
		await tick();
		whole?.querySelector<HTMLElement>(what)?.focus();
	}
	/** Does it here, says it, then moves on to that button. */
	const then = (what: string) =>
		stay((answer) => {
			ondone(answer);
			void focusOn(what);
		});
	function edit() {
		editing = true;
	}
	async function stop() {
		editing = false;
		await focusOn('.edit');
	}
</script>

<div bind:this={whole} class="whole">
	{#if comment.removed}
		<p id="removed-{comment.id}" class="removed">{t.removed}</p>
		<form method="POST" action="?/undo" use:enhance={then('.edit')}>
			<input type="hidden" name="id" value={comment.id} />
			<button class="text-link undo" aria-describedby="removed-{comment.id}">{t.undo}</button>
		</form>
	{:else}
		<Photo username={comment.author} photo={comment.photo} mine={comment.mine} />
		<div class="text">
			<div class="head">
				<p>
					<strong>{comment.author ?? t.deleted}</strong>
					{#if asked}
						<span class="chip asked">
							<IconHelp size={16} aria-hidden="true" />{i18n.t.questions.title}
						</span>
					{:else if comment.fromTeam}
						<span class="chip"><img src={logo} alt="" width="16" height="16" />{t.team}</span>
					{/if}
					{#if comment.helped}
						<span class="chip helped">
							<IconThumb size={16} aria-hidden="true" />{i18n.t.questions.helped}
						</span>
					{/if}
					<span class="when">
						<time datetime={comment.createdAt.toISOString()}>
							{i18n.t.ago(comment.createdAt, now)}
						</time>
						{#if comment.edited}· {t.edited}{/if}
					</span>
				</p>
				{#if comment.mine && !editing}
					<div class="own">
						<button type="button" class="edit" title={t.edit} aria-label={t.edit} onclick={edit}>
							<IconPencil size={20} aria-hidden="true" />
						</button>
						<form method="POST" action="?/remove" use:enhance={then('.undo')}>
							<input type="hidden" name="id" value={comment.id} />
							<button title={t.remove} aria-label={t.remove}>
								<IconTrash size={20} aria-hidden="true" />
							</button>
						</form>
					</div>
				{/if}
			</div>
			{#if editing}
				<CommentBox
					id="edit-{comment.id}"
					action="?/edit"
					comment={comment.id}
					label={t.edit}
					text={comment.typed}
					pictures={comment.pictures}
					focus
					send={t.save}
					sending={t.saving}
					oncancel={stop}
					ondone={(answer: Answer | undefined) => {
						ondone(answer);
						return stop();
					}}
				/>
			{:else}
				<WrittenText text={comment.written} />
				<Pictures pictures={comment.pictures} small />
				{#if judge && !comment.mine}
					<form method="POST" action="?/helps" use:enhance={stay(ondone)}>
						<input type="hidden" name="id" value={comment.id} />
						<input type="hidden" name="wanted" value={comment.helped ? 'no' : 'yes'} />
						<button class="text-link">
							{#if comment.helped}
								{i18n.t.questions.notAfterAll}
							{:else}
								<IconThumb size={20} aria-hidden="true" />{i18n.t.questions.helps}
							{/if}
						</button>
					</form>
				{/if}
			{/if}
		</div>
	{/if}
</div>

<style>
	.whole {
		display: flex;
		gap: 16px;
		padding-block: 20px;
	}

	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.head p {
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		font-size: 15px;
		line-height: 22px;
	}

	strong {
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.when {
		color: var(--text-3);
		font-size: 14px;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 1px 8px;
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: 14px;
		line-height: 20px;
		font-weight: 600;
	}

	.asked {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.helped > :global(svg) {
		color: var(--success);
	}

	/* Targets of 44 px that do not push the text down. */
	.own {
		flex: none;
		display: flex;
		margin-block: -11px;
		margin-right: -8px;
	}

	.own button {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-3);
		cursor: pointer;
	}

	.own button:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.removed {
		align-self: center;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}
</style>
