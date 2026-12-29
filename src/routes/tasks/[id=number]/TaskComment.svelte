<script lang="ts">
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import Bubble from '#lib/components/Bubble.svelte';
	import CommentBox from '#lib/components/CommentBox.svelte';
	import FoldedBubble from '#lib/components/FoldedBubble.svelte';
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

<div bind:this={whole}>
	{#if comment.removed}
		<FoldedBubble>
			<p id="removed-{comment.id}">{t.removed}</p>
			<form method="POST" action="?/undoComment" use:enhance={then('.edit')}>
				<input type="hidden" name="id" value={comment.id} />
				<button class="text-link undo" aria-describedby="removed-{comment.id}">{t.undo}</button>
			</form>
		</FoldedBubble>
	{:else}
		<Bubble
			username={comment.author}
			photo={comment.photo}
			mine={comment.mine}
			name={comment.author ?? t.deleted}
			at={comment.createdAt}
			{now}
			facts={[comment.edited && t.edited, comment.via && i18n.t.agents.via(comment.via)]}
			own={comment.mine && !editing ? own : undefined}
		>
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
		</Bubble>
	{/if}
</div>

{#snippet own()}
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
{/snippet}
