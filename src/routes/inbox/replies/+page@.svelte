<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconNone from '@tabler/icons-svelte/icons/message-2';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import { inboxAddress, repliesAddress } from '#lib/address.ts';
	import { LONGEST_COMMENT } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { LONGEST_REPLY_NAME, type SavedReply } from '#lib/requests.ts';
	import { readWritten } from '#lib/writing/written.ts';
	import type { ActionData, PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.savedReplies);

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	type Answer = Partial<Exclude<ActionData, null>> & { failed?: true; saved?: true };
	let latest = $state<Answer>();
	const answer = $derived<Answer | undefined>(latest ?? form ?? undefined);
	const removed = $derived(answer?.removed);
	const said = $derived.by(() => {
		if (removed) return t.did.removed(removed.name);
		if (answer?.undone) return t.did.undone;
		return answer?.saved ? t.did.saved : '';
	});
	const wrong = $derived.by(() => {
		if (answer?.failed) return i18n.t.comments.failed;
		switch (answer?.why) {
			case 'name':
			case 'text':
				return t.empty[answer.why];
			case 'long':
				return i18n.t.comments.long(LONGEST_COMMENT);
			case 'gone':
				return t.gone;
			default:
				return undefined;
		}
	});

	let status = $state<HTMLElement>();
	const send: SubmitFunction =
		({ action }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect' && action.search === '?/save') {
				latest = { saved: true };
				await goto(repliesAddress(), { replace: true, reset: false, refreshAll: true });
			} else if (result.type === 'redirect') {
				return update();
			} else {
				// The list first: a reply that comes back is a new one, and its old line must not answer.
				if (result.type === 'success') await refreshAll();
				latest = result.type === 'error' ? { failed: true } : (result.data as Answer);
			}
			await tick();
			if (latest?.why && action.search === '?/save') {
				document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			} else status?.focus();
		};

	/** The cursor goes where someone writes. */
	const start = (field: HTMLElement) => {
		field.focus();
	};
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

{#snippet edit(reply: SavedReply | undefined)}
	<form method="POST" action="?/save" class="edit" use:enhance={send}>
		{#if reply}<input type="hidden" name="id" value={reply.id} />{/if}
		<div class="field">
			<label for="name">{t.name}</label>
			<input
				{@attach start}
				id="name"
				name="name"
				type="text"
				autocomplete="off"
				maxlength={LONGEST_REPLY_NAME}
				value={answer?.sent?.name ?? reply?.name ?? ''}
				placeholder={t.nameExample}
				aria-invalid={answer?.why === 'name'}
				aria-describedby={answer?.why === 'name' ? 'reply-error name-hint' : 'name-hint'}
			/>
			<p id="name-hint" class="hint">{t.nameHint}</p>
		</div>
		<div class="field">
			<label for="text">{t.text}</label>
			<textarea
				id="text"
				name="text"
				rows="4"
				value={answer?.sent?.text ?? reply?.text ?? ''}
				placeholder={t.textExample}
				aria-invalid={answer?.why === 'text' || answer?.why === 'long'}
				aria-describedby={answer?.why ? 'reply-error text-hint' : 'text-hint'}></textarea>
			<p id="text-hint" class="hint">{t.textHint}</p>
		</div>
		{#if wrong}
			<p id="reply-error" class="error" role="alert">
				<IconAlert size={20} aria-hidden="true" />{wrong}
			</p>
		{/if}
		<div class="actions">
			<button class="button">{t.save}</button>
			<a
				class="button quiet"
				href={repliesAddress()}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
				onclick={() => (latest = {})}
			>
				{t.cancel}
			</a>
		</div>
	</form>
{/snippet}

<a class="text-link back" href={inboxAddress()}>
	<IconBack size={20} aria-hidden="true" />{i18n.t.teamPages.inbox}
</a>
<div class="heading">
	<h1>{t.title}</h1>
	<p>{t.intro}</p>
	{#if data.replies.length > 0 && data.edit !== 'new'}
		<a class="button quiet" href={repliesAddress('new')} data-sveltekit-reset="false">{t.add}</a>
	{/if}
</div>

<div class="result" class:wrong={wrong && !data.edit} bind:this={status} tabindex="-1">
	<p role="status">
		{#if said}<IconDone size={20} aria-hidden="true" />{said}{/if}
	</p>
	{#if removed}
		<form method="POST" action="?/undo" use:enhance={send}>
			<input type="hidden" name="name" value={removed.name} />
			<input type="hidden" name="text" value={removed.text} />
			<button class="text-link">{t.undo}</button>
		</form>
	{/if}
	{#if wrong && !data.edit}
		<p role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</div>

{#if data.edit === 'new'}{@render edit(undefined)}{/if}
{#if data.replies.length > 0}
	<ul>
		{#each data.replies as reply (reply.id)}
			<li>
				{#if data.edit === reply.id}
					{@render edit(reply)}
				{:else}
					<div class="reply">
						<div>
							<h2>{reply.name}</h2>
							<WrittenText text={readWritten(reply.text)} />
						</div>
						<div class="own">
							<a
								href={repliesAddress(reply.id)}
								title={t.edit(reply.name)}
								aria-label={t.edit(reply.name)}
								data-sveltekit-reset="false"
								onclick={() => (latest = {})}
							>
								<IconPencil size={20} aria-hidden="true" />
							</a>
							<form method="POST" action="?/remove" use:enhance={send}>
								<input type="hidden" name="id" value={reply.id} />
								<button title={t.remove(reply.name)} aria-label={t.remove(reply.name)}>
									<IconTrash size={20} aria-hidden="true" />
								</button>
							</form>
						</div>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{:else if data.edit !== 'new'}
	<EmptyList icon={IconNone} title={t.none} text={t.noneHint}>
		<a class="button" href={repliesAddress('new')} data-sveltekit-reset="false">{t.add}</a>
	</EmptyList>
{/if}

<style>
	.back {
		margin-top: -16px;
	}

	.heading {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 4px 24px;
	}

	.heading p {
		grid-column: 1;
		color: var(--text-2);
	}

	.heading .button {
		grid-area: 1 / 2 / span 2;
	}

	.result {
		min-height: 44px;
		margin-top: 4px;
	}

	.result:focus {
		outline: none;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.reply {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 24px;
		padding-block: 20px;
	}

	.reply > :first-child {
		min-width: 0;
	}

	h2 {
		font-size: 19px;
		line-height: 28px;
		overflow-wrap: anywhere;
	}

	.reply h2 {
		margin-bottom: 4px;
	}

	/* Targets of 44 px that do not push the text down. */
	.own {
		flex: none;
		display: flex;
		margin: -8px -8px -8px 0;
	}

	.own :is(button, a) {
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

	.own :is(button, a):hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.edit {
		display: flex;
		flex-direction: column;
		gap: 20px;
		margin-bottom: 16px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	li .edit {
		margin-block: 16px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	label {
		font-weight: 600;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	input[type='text'],
	textarea {
		display: block;
		width: 100%;
		min-height: 52px;
		padding: 12px 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
	}

	textarea {
		min-height: 128px;
		max-height: 60vh;
		resize: vertical;
		field-sizing: content;
	}

	:is(input[type='text'], textarea):hover {
		border-color: var(--border-hover);
	}

	:is(input[type='text'], textarea):focus {
		border-color: var(--violet);
	}

	:is(input[type='text'], textarea)[aria-invalid='true'] {
		border-color: var(--danger);
	}

	:is(input, textarea)::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	.error {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	@media (max-width: 700px) {
		.heading {
			grid-template-columns: minmax(0, 1fr);
		}

		.heading .button {
			grid-area: auto;
			margin-top: 12px;
		}

		.edit {
			padding: 16px;
		}

		.actions .button {
			flex: 1 1 auto;
		}
	}
</style>
