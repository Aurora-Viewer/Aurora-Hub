<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import { epicAddress } from '#lib/address.ts';
	import { LONGEST_TITLE } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { LONGEST_GOAL, type EpicPage } from '#lib/tasks.ts';

	// What an epic says, to change it: its title, its goal, who answers for it and the version it
	// should be in.
	interface Typed {
		title: string;
		goal: string;
		owner?: string | undefined;
		release: string;
	}
	interface Props {
		epic: EpicPage;
		/** Who can answer for it. */
		owners: { id: string; username: string }[];
		/** What the server refused, when the page was sent without JavaScript. */
		refused: (Typed & { edit: string }) | undefined;
		/** It is saved, or left. */
		onclose: (saved: boolean) => Promise<void>;
	}
	let { epic, owners, refused, onclose }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.epics);

	const text = $state<Required<Typed>>(
		untrack(() => ({
			title: refused?.title ?? epic.title,
			goal: refused?.goal ?? epic.goal,
			owner: (refused ? refused.owner : epic.owner?.id) ?? '',
			release: refused?.release ?? epic.release ?? ''
		}))
	);
	let field: HTMLInputElement;
	onMount(() => {
		field.focus();
	});
	let busy = $state(false);
	let answer = $state<string>();
	const wrong = $derived(answer ?? refused?.edit);
	const said = $derived.by(() => {
		switch (wrong) {
			case undefined:
				return undefined;
			case 'title':
				return t.wrong.title;
			case 'goal':
				return t.wrong.goal(LONGEST_GOAL);
			case 'release':
				return t.wrong.release;
			case 'changed':
				return t.wrong.changed;
			default:
				return i18n.t.teamHalf.failed;
		}
	});
	// Whoever owns it may not be of the team any more.
	const choices = $derived(
		epic.owner && !owners.some(({ id }) => id === epic.owner?.id) ? [epic.owner, ...owners] : owners
	);
	/** What it says now, when someone else changed it meanwhile. */
	const theirs = $derived(
		[epic.title, epic.goal, epic.owner?.username, epic.release].filter(Boolean).join(' · ')
	);
</script>

<form
	method="POST"
	action="?/edit"
	use:enhance={({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'success') await onclose(true);
			else if (result.type === 'redirect') await update();
			else {
				// What was typed stays, whatever happened.
				answer = result.type === 'failure' ? String(result.data?.['edit']) : 'failed';
				if (answer === 'changed') await refreshAll();
			}
			busy = false;
		};
	}}
>
	<input type="hidden" name="version" value={epic.version} />
	<label for="epic-title">{t.title}</label>
	<input
		bind:this={field}
		bind:value={text.title}
		id="epic-title"
		name="title"
		maxlength={LONGEST_TITLE}
		autocomplete="off"
		aria-invalid={wrong === 'title' ? 'true' : undefined}
		aria-describedby={wrong === 'title' ? 'epic-wrong' : undefined}
	/>
	<label for="epic-goal">{t.goal}</label>
	<textarea
		bind:value={text.goal}
		id="epic-goal"
		name="goal"
		rows="3"
		maxlength={LONGEST_GOAL}
		placeholder={t.goalExample}
		aria-invalid={wrong === 'goal' ? 'true' : undefined}
		aria-describedby={wrong === 'goal' ? 'epic-wrong goal-hint' : 'goal-hint'}></textarea>
	<p id="goal-hint" class="hint">{t.goalHint}</p>
	<div class="two">
		<div>
			<label for="epic-owner">{t.owner}</label>
			<span class="menu">
				<select id="epic-owner" name="owner" bind:value={text.owner} autocomplete="off">
					<option value="">{i18n.t.work.nobody}</option>
					{#each choices as { id, username } (id)}
						<option value={id}>{username}</option>
					{/each}
				</select>
				<IconDown size={20} aria-hidden="true" />
			</span>
		</div>
		<div>
			<label for="epic-release">{t.release}</label>
			<input
				bind:value={text.release}
				id="epic-release"
				name="release"
				maxlength="40"
				placeholder={t.releaseExample}
				autocomplete="off"
				aria-invalid={wrong === 'release' ? 'true' : undefined}
				aria-describedby={wrong === 'release' ? 'epic-wrong' : undefined}
			/>
		</div>
	</div>
	{#if said}
		<p id="epic-wrong" class="wrong" role="alert">
			<IconAlert size={20} aria-hidden="true" />{said}
		</p>
	{/if}
	{#if wrong === 'changed'}<p class="theirs">{theirs}</p>{/if}
	<div class="buttons">
		<button class="button" aria-disabled={busy}>{i18n.t.tasks.save}</button>
		<a
			class="text-link"
			href={epicAddress(epic.id)}
			onclick={(event) => {
				event.preventDefault();
				void onclose(false);
			}}
		>
			{i18n.t.teamHalf.cancel}
		</a>
	</div>
</form>

<style>
	form,
	.two > div {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	label {
		font-weight: 600;
	}

	form > label:not(:first-of-type),
	.two {
		margin-top: 12px;
	}

	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
		gap: 20px;
	}

	input:not([type='hidden']),
	select,
	textarea {
		width: 100%;
		min-height: 52px;
		padding: 0 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
	}

	textarea {
		padding-block: 12px;
		resize: vertical;
		/* It grows with the text, where the browser can. */
		field-sizing: content;
		min-height: 98px;
	}

	:is(input, select, textarea):focus {
		border-color: var(--violet);
	}

	[aria-invalid='true'] {
		border-color: var(--danger);
	}

	::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	.menu {
		position: relative;
		display: flex;
		align-items: center;
	}

	.menu > :global(svg) {
		position: absolute;
		right: 14px;
		color: var(--text-2);
		pointer-events: none;
	}

	select {
		appearance: none;
		padding-right: 44px;
		text-overflow: ellipsis;
		cursor: pointer;
	}

	option {
		background: var(--surface);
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
		margin-top: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.theirs {
		margin-left: 28px;
		overflow-wrap: anywhere;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
		margin-top: 12px;
	}

	.button {
		min-height: 48px;
	}
</style>
