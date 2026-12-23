<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconDriver from '@tabler/icons-svelte/icons/cpu';
	import IconLink from '@tabler/icons-svelte/icons/link';
	import IconTitle from '@tabler/icons-svelte/icons/pencil';
	import IconUnlink from '@tabler/icons-svelte/icons/unlink';
	import { enhance } from '$app/forms';
	import { crashesAddress, postAddress } from '#lib/address.ts';
	import { LONGEST_TITLE } from '#lib/board.ts';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import TeamBox from '#lib/components/TeamBox.svelte';
	import type { CrashAnswer, CrashAsk, CrashPlace, CrashRow, OpenCrash } from '#lib/crashes.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { act, actionOf, focusOn, quiet, show } from './acting.ts';
	import CrashStatus from './CrashStatus.svelte';

	// What was decided about a group, and what can be: one box at a time takes the place of the buttons.
	interface Props {
		crash: CrashRow;
		undo: OpenCrash['undo'];
		place: CrashPlace;
		answer: CrashAnswer | undefined;
		/** Nothing once a box is closed without an answer. */
		ondone: (answer: CrashAnswer | undefined) => void;
	}
	let { crash, undo, place, answer, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.crashes);
	const { linked, state: stands } = $derived(crash);

	/** What sends each box. */
	const ACTIONS = { problem: 'link', version: 'fix', title: 'name' } as const;
	const refused = $derived(answer && 'ask' in answer ? answer : undefined);
	const ask = $derived(place.ask ?? refused?.ask);
	const isOpen = $derived(stands.is === 'open' || stands.is === 'back');
	/** What is most useful next. */
	const main = $derived<CrashAsk | undefined>(
		isOpen ? (linked ? 'version' : 'problem') : undefined
	);

	let text = $derived.by(() => {
		if (refused) return refused.text;
		return ask === 'title' && !crash.byAi ? (crash.title ?? '') : '';
	});
	const wrong = $derived.by(() => {
		if (!refused || refused.ask !== ask) return undefined;
		return refused.why === 'long' ? t.tooLong(LONGEST_TITLE) : t.ask[refused.ask].wrong;
	});
	const failed = $derived.by(() => {
		if (!answer || !('why' in answer) || 'ask' in answer) return undefined;
		return answer.why === 'failed' ? i18n.t.teamHalf.failed : t[answer.why];
	});
	const undone = $derived(answer && 'done' in answer && answer.done === 'undone');
	const said = $derived.by(() => {
		if (undone) return t.did.undone;
		if (!undo || undo.what === 'back') return undefined;
		return undo.what === 'linked' && !linked ? t.did.unlinked : t.did[undo.what];
	});

	const send = $derived(
		act(place, async (went) => {
			ondone(went);
			if ('ask' in went) await focusOn('team-text');
			else if ('done' in went) await focusOn('undo-crash', 'ask-problem', 'ask-version', 'reopen');
		})
	);
	async function close() {
		const was = ask;
		ondone(undefined);
		await show(quiet(place));
		await focusOn(`ask-${was ?? ''}`);
	}
</script>

{#snippet opener(one: CrashAsk, Icon: typeof IconLink)}
	<a
		id="ask-{one}"
		class={one === main ? 'button' : 'text-link'}
		href={crashesAddress({ ...place, ask: one })}
		data-sveltekit-reset="false"
		data-sveltekit-replacestate
	>
		{#if one !== main}<Icon size={20} aria-hidden="true" />{/if}{t.ask[one].open}
	</a>
{/snippet}

{#snippet button(name: 'driver' | 'unlink', words: string, Icon: typeof IconLink)}
	<form method="POST" action={actionOf(name, place)} use:enhance={send}>
		<input type="hidden" name="id" value={crash.id} />
		<button class="text-link"><Icon size={20} aria-hidden="true" />{words}</button>
	</form>
{/snippet}

<div class="decisions">
	<div class="stands">
		<CrashStatus state={stands} />
		{#if stands.is === 'back'}<p class="hint">{t.backHint}</p>{/if}
	</div>
	{#if linked}
		<div class="linked">
			<p class="hint">{t.linked}</p>
			<p><a href={postAddress(linked)}>{linked.title}</a></p>
			<p class="hint"><StatusLabel post={linked} /></p>
		</div>
	{/if}

	{#if ask}
		{@const { label, hint, example, send: words } = t.ask[ask]}
		{#key ask}
			<TeamBox
				action={actionOf(ACTIONS[ask], place)}
				{label}
				{hint}
				{example}
				send={words}
				short
				bind:text
				{wrong}
				onsend={send}
				cancel={crashesAddress(quiet(place))}
				oncancel={() => void close()}
			>
				<input type="hidden" name="id" value={crash.id} />
			</TeamBox>
		{/key}
	{:else}
		{#if main === 'problem'}
			{@render opener('problem', IconLink)}
		{:else if main === 'version'}
			{@render opener('version', IconDone)}
		{:else}
			<form method="POST" action={actionOf('open', place)} use:enhance={send}>
				<input type="hidden" name="id" value={crash.id} />
				<button id="reopen" class="button quiet">{t.reopen}</button>
			</form>
		{/if}
		<div class="more">
			{#if main !== 'problem' && !linked}{@render opener('problem', IconLink)}{/if}
			{#if main !== 'version'}{@render opener('version', IconDone)}{/if}
			{#if stands.is !== 'driver'}{@render button('driver', t.driver, IconDriver)}{/if}
			{@render opener('title', IconTitle)}
			{#if linked}{@render button('unlink', t.unlink, IconUnlink)}{/if}
		</div>
		{#if failed}
			<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{failed}</p>
		{/if}
	{/if}

	<div class="said">
		<p role="status">
			{#if said && !ask}<IconDone size={20} aria-hidden="true" />{said}{/if}
		</p>
		{#if undo && !undone && !ask}
			<form method="POST" action={actionOf('undo', place)} use:enhance={send}>
				<input type="hidden" name="id" value={crash.id} />
				<input type="hidden" name="made" value={undo.id} />
				<button id="undo-crash" class="text-link">{i18n.t.teamHalf.undo}</button>
			</form>
		{/if}
	</div>
</div>

<style>
	.decisions {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.linked {
		overflow-wrap: anywhere;
	}

	.linked a {
		font-weight: 600;
	}

	.button {
		width: 100%;
		min-height: 48px;
		font-size: 16px;
	}

	.more {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}

	/* A link, among buttons. */
	.more a {
		padding-inline: 4px;
		font-size: 16px;
	}

	.wrong,
	.said p {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.wrong {
		color: var(--danger);
	}

	.said p > :global(svg) {
		color: var(--success);
	}

	.said .text-link {
		margin-left: 24px;
	}
</style>
