<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import type { ResolvedPathname } from '$app/types';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import { getI18n } from '#lib/i18n/context.ts';
	import { can, type Holder } from '#lib/roles.ts';

	// "Create the GitHub issue now?" It takes the place of the button that was pressed.
	interface Props {
		action: string;
		/** What it changes. */
		hint: string;
		who: Holder;
		/** The labels it takes during the bugfix freeze, when it has none of them. */
		needs: string[] | undefined;
		wrong: string | undefined;
		send: SubmitFunction;
		oncancel: () => void;
		/** The page without the question, when it is in the address. */
		cancel?: ResolvedPathname;
		/** The issue is there already, for who can link it. */
		onlink?: (() => void) | undefined;
		/** The page with that question. */
		link?: ResolvedPathname | undefined;
	}
	let { action, hint, who, needs, wrong, send, oncancel, cancel, onlink, link }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.teamHalf);
	/** It waits until the freeze ends, but for a founder. */
	const stopped = $derived(!!needs && !can(who, 'freeze'));

	let whole = $state<HTMLElement>();
	onMount(() => whole?.querySelector<HTMLElement>('button, a')?.focus());
</script>

<form bind:this={whole} method="POST" {action} class="start" use:enhance={send}>
	{#if stopped && needs}
		<p class="ask" id="start-ask">{i18n.t.freeze.stopped(needs)}</p>
	{:else}
		<p class="ask" id="start-ask">{needs ? i18n.t.freeze.ask(needs) : t.start.ask}</p>
		{#if needs}<input type="hidden" name="anyway" value="yes" />{/if}
		<p class="hint">{hint}</p>
	{/if}
	{#if wrong}
		<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
	<div class="buttons">
		{#if !stopped}
			<button class="button" aria-describedby="start-ask">
				{needs ? i18n.t.freeze.yes : t.start.yes}
			</button>
		{/if}
		{#if cancel}
			<a
				class="text-link"
				href={cancel}
				onclick={(event) => {
					event.preventDefault();
					oncancel();
				}}
			>
				{t.cancel}
			</a>
		{:else}
			<button type="button" class="text-link" onclick={oncancel}>{t.cancel}</button>
		{/if}
	</div>
	{#if link}
		<a class="text-link there" href={link} data-sveltekit-reset="false" data-sveltekit-replacestate>
			{t.start.there}
		</a>
	{:else if onlink}
		<button type="button" class="text-link there" onclick={onlink}>{t.start.there}</button>
	{/if}
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}

	.ask {
		font-weight: 600;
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
		margin-top: 4px;
	}

	.button {
		min-height: 48px;
		padding-inline: 20px;
		font-size: 16px;
	}

	/* Under the words above it. */
	.there {
		margin-left: -4px;
	}

	a.there {
		padding-inline: 4px;
		font-size: 16px;
	}
</style>
