<script lang="ts">
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import CommentBox from '#lib/components/CommentBox.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import Pictures from '#lib/components/Pictures.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { stay } from '#lib/stay.ts';
	import type { TaskComment } from '#lib/tasks.ts';

	// What someone of the team said under a task. Its own author changes it or removes it.
	let { comment, now }: { comment: TaskComment; now: Date } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.comments);

	let whole = $state<HTMLElement>();
	let editing = $state(false);

	/** The button that was pressed is gone: the one that takes its place gets the focus. */
	async function focusOn(what: string) {
		await tick();
		whole?.querySelector<HTMLElement>(what)?.focus();
	}
	const then = (what: string) => stay(() => void focusOn(what));
	async function stop() {
		editing = false;
		await focusOn('.edit');
	}
</script>

<div bind:this={whole} class="whole">
	{#if comment.removed}
		<p id="removed-{comment.id}" class="removed">{t.removed}</p>
		<form method="POST" action="?/undoComment" use:enhance={then('.edit')}>
			<input type="hidden" name="id" value={comment.id} />
			<button class="text-link undo" aria-describedby="removed-{comment.id}">{t.undo}</button>
		</form>
	{:else}
		<Photo username={comment.author} photo={comment.photo} mine={comment.mine} />
		<div class="text">
			<div class="head">
				<p>
					<strong>{comment.author ?? t.deleted}</strong>
					<span class="when">
						<time datetime={comment.createdAt.toISOString()}>
							{i18n.t.ago(comment.createdAt, now)}
						</time>
						{#if comment.edited}· {t.edited}{/if}
						{#if comment.via}· {i18n.t.agents.via(comment.via)}{/if}
					</span>
				</p>
				{#if comment.mine && !editing}
					<div class="own">
						<button
							type="button"
							class="edit"
							title={t.edit}
							aria-label={t.edit}
							onclick={() => (editing = true)}
						>
							<IconPencil size={20} aria-hidden="true" />
						</button>
						<form method="POST" action="?/removeComment" use:enhance={then('.undo')}>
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
					action="?/editComment"
					comment={comment.id}
					label={t.edit}
					text={comment.typed}
					pictures={comment.pictures}
					focus
					send={t.save}
					sending={t.saving}
					oncancel={stop}
					ondone={stop}
				/>
			{:else}
				<WrittenText text={comment.written} />
				<Pictures pictures={comment.pictures} small />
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
