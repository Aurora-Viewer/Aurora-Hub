<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import { taskAddress } from '#lib/address.ts';
	import { LONGEST_BODY, LONGEST_TITLE, MOST_PICTURES } from '#lib/board.ts';
	import Pictures from '#lib/components/Pictures.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { TaskPage } from '#lib/tasks.ts';
	import Editor from '#lib/writing/Editor.svelte';

	// The title and the text of a task, to change them. When someone else changed them meanwhile,
	// both are there: nothing is lost, and whoever writes last has read the other one.
	interface Refused {
		edit: string;
		title: string;
		body: string;
		name?: string | undefined;
	}
	interface Props {
		task: TaskPage;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: Refused | undefined;
		/** It is saved, or left. */
		onclose: (saved: boolean) => Promise<void>;
	}
	let { task, refused, onclose }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);

	let title = $state(untrack(() => refused?.title ?? task.title));
	let field: HTMLInputElement;
	onMount(() => {
		field.focus();
	});
	let busy = $state(false);
	let answer = $state<Pick<Refused, 'edit' | 'name'>>();
	const wrong = $derived(answer ?? refused);
	const said = $derived.by(() => {
		switch (wrong?.edit) {
			case undefined:
				return undefined;
			case 'title':
				return t.wrong.title;
			case 'long':
				return t.wrong.long(LONGEST_BODY);
			case 'changed':
				return t.wrong.changed;
			case 'pictures':
				return i18n.t.editor.tooManyPictures(MOST_PICTURES);
			case 'picture':
				return i18n.t.editor.wrongPicture(wrong?.name ?? '');
			default:
				return i18n.t.comments.failed;
		}
	});
</script>

<form
	method="POST"
	enctype="multipart/form-data"
	action="?/edit"
	use:enhance={({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'success') await onclose(true);
			else if (result.type === 'redirect') await update();
			else {
				// What was typed stays, whatever happened.
				answer =
					result.type === 'failure' ? (result.data as unknown as Refused) : { edit: 'failed' };
				if (answer.edit === 'changed') await refreshAll();
			}
			busy = false;
		};
	}}
>
	<input type="hidden" name="version" value={task.version} />
	<label for="task-title">{t.title}</label>
	<input
		bind:this={field}
		bind:value={title}
		id="task-title"
		name="title"
		maxlength={LONGEST_TITLE}
		autocomplete="off"
		aria-invalid={wrong?.edit === 'title' ? 'true' : undefined}
		aria-describedby={said ? 'task-wrong' : undefined}
	/>
	<p id="task-text" class="label">{t.text}</p>
	<Editor
		id="task-body"
		name="body"
		text={refused?.body ?? task.typed}
		pictures={task.pictures}
		labelledby="task-text"
		describedby="task-hint"
		invalid={wrong?.edit === 'long'}
		{busy}
		tall
	/>
	<p id="task-hint" class="hint">{t.textHint}</p>
	{#if said}
		<p id="task-wrong" class="wrong" role="alert">
			<IconAlert size={20} aria-hidden="true" />{said}
		</p>
	{/if}
	<div class="buttons">
		<button class="button" aria-disabled={busy}>{t.save}</button>
		<a
			class="text-link"
			href={taskAddress(task.id)}
			onclick={(event) => {
				event.preventDefault();
				void onclose(false);
			}}
		>
			{i18n.t.teamHalf.cancel}
		</a>
	</div>
	{#if wrong?.edit === 'changed'}
		<div class="theirs">
			<h2>{t.theirs}</h2>
			<p class="title">{task.title}</p>
			{#if task.written.length > 0}<WrittenText text={task.written} />{/if}
			<Pictures pictures={task.pictures} small />
		</div>
	{/if}
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	label,
	.label {
		font-weight: 600;
	}

	.label {
		margin-top: 12px;
	}

	input:not([type='hidden']) {
		width: 100%;
		height: 52px;
		padding-inline: 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
	}

	input:focus {
		border-color: var(--violet);
	}

	input[aria-invalid='true'] {
		border-color: var(--danger);
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.wrong {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
		margin-top: 8px;
	}

	.button {
		min-height: 48px;
	}

	.theirs {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 16px;
		padding-top: 20px;
		border-top: 1px solid var(--divider);
	}

	.theirs h2 {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
