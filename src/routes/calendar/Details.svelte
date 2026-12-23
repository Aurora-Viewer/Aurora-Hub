<script lang="ts">
	import IconClose from '@tabler/icons-svelte/icons/x';
	import IconPencil from '@tabler/icons-svelte/icons/pencil';
	import IconRepeat from '@tabler/icons-svelte/icons/repeat';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import { enhance, type SubmitFunction } from '$app/forms';
	import type { ResolvedPathname } from '$app/types';
	import { eventAddress } from '#lib/address.ts';
	import { keyOf, titleOf, WHICH, type Happening } from '#lib/calendar.ts';
	import { sayDays, sayHours, sayThere } from '#lib/components/when.ts';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { readWritten } from '#lib/writing/written.ts';

	// An event on one of its days, opened in its place. One that comes back asks how much of it is
	// changed or removed.
	interface Props {
		event: Happening;
		zone: string;
		ask: 'change' | 'remove' | undefined;
		/** The same page with this event open, with a question or without. */
		here: (ask?: 'change' | 'remove') => ResolvedPathname;
		/** The page without it. */
		closed: ResolvedPathname;
		send: SubmitFunction;
	}
	let { event, zone, ask, here, closed, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.calendar);
	const key = $derived(keyOf(event));
	const there = $derived(sayThere(event, i18n.t));

	let whole = $state<HTMLElement>();
	// The question took the place of what was pressed.
	$effect(() => {
		if (ask) whole?.querySelector<HTMLElement>('[role="group"]')?.focus();
	});
</script>

<article bind:this={whole} aria-label={titleOf(event, t)}>
	<header>
		<h3>{titleOf(event, t)}</h3>
		<a
			class="icon"
			href={closed}
			title={t.close}
			aria-label={t.close}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			<IconClose size={20} aria-hidden="true" />
		</a>
	</header>
	<p class="when">
		{sayDays(event, i18n.t)}<br />{sayHours(event, zone, i18n.t)}
		{#if there}<span class="quiet">{there}</span>{/if}
	</p>
	{#if event.repeat}
		<p class="quiet">
			<IconRepeat size={18} aria-hidden="true" />{t.repeats(event.repeat, event.on)}
		</p>
	{/if}
	{#if event.text}<div class="text"><WrittenText text={readWritten(event.text)} /></div>{/if}
	{#if event.who && event.kind !== 'away'}
		<p class="quiet">{t.by(event.who.username)}</p>
	{/if}

	{#if event.may && ask}
		<div class="asking" role="group" aria-label={t.ask[ask]} tabindex="-1">
			<p>{t.ask[ask]}</p>
			{#if ask === 'change'}
				{#each WHICH as which (which)}
					<a class="button quiet" href={eventAddress({ event: key, which })}>{t.which[which]}</a>
				{/each}
			{:else}
				<form method="POST" action="?/remove" use:enhance={send}>
					<input type="hidden" name="event" value={key} />
					{#each WHICH as which (which)}
						<button class="button quiet" name="which" value={which}>{t.which[which]}</button>
					{/each}
				</form>
			{/if}
			<a class="text-link" href={here()} data-sveltekit-reset="false" data-sveltekit-replacestate>
				{t.cancel}
			</a>
		</div>
	{:else if event.may}
		<div class="actions">
			{#if event.repeat}
				{#each [{ what: 'change', icon: IconPencil }, { what: 'remove', icon: IconTrash }] as const as { what, icon: Icon } (what)}
					<a
						class="text-link"
						href={here(what)}
						data-sveltekit-reset="false"
						data-sveltekit-replacestate
					>
						<Icon size={18} aria-hidden="true" />{t[what]}
					</a>
				{/each}
			{:else}
				<a class="text-link" href={eventAddress({ event: key, which: 'all' })}>
					<IconPencil size={18} aria-hidden="true" />{t.change}
				</a>
				<form method="POST" action="?/remove" use:enhance={send}>
					<input type="hidden" name="event" value={key} />
					<input type="hidden" name="which" value="all" />
					<button class="text-link"><IconTrash size={18} aria-hidden="true" />{t.remove}</button>
				</form>
			{/if}
		</div>
	{/if}
</article>

<style>
	article {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 16px 20px 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
		background: var(--surface);
		overflow-wrap: anywhere;
	}

	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.icon {
		flex: none;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		margin: -8px -12px -8px 0;
		border-radius: var(--radius);
		color: var(--text-3);
	}

	.icon:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.when {
		font-size: 16px;
		line-height: 24px;
	}

	.quiet:not(.button) {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	p.quiet {
		display: flex;
		align-items: flex-start;
		gap: 8px;
	}

	p.quiet > :global(svg) {
		margin-top: 2px;
	}

	/* French writes its days small. */
	.when::first-letter {
		text-transform: uppercase;
	}

	.when .quiet {
		display: block;
	}

	.text {
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0 20px;
	}

	.text-link {
		padding-inline: 0;
		font-size: 16px;
	}

	.asking,
	.asking form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.asking:focus {
		outline: none;
	}

	.asking p {
		font-weight: 600;
	}

	.asking .button {
		min-height: 44px;
		padding-block: 6px;
		font-size: 16px;
	}

	.asking > .text-link {
		align-self: center;
	}
</style>
