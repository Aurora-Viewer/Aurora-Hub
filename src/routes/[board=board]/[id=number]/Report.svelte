<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconFlag from '@tabler/icons-svelte/icons/flag-filled';
	import type { Hiding } from '#lib/address.ts';
	import type { Answer, Kind } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { FAULTS, LONGEST_REPORT, type Fault, type Reported } from '#lib/reports.ts';
	import { readAnswer } from '#lib/stay.ts';
	import type { ActionData } from './$types';
	import { askAddress, bring, focusOn, leave } from './hiding.ts';

	// What is wrong with a post or a comment, for the moderators. Escape is "Cancel". Once it is sent,
	// one line says what became of it, to whoever sent it only.
	interface Props {
		post: { id: number; kind: Kind };
		about: Hiding;
		/** What became of it, once it is sent. */
		reported: Reported | null;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: ActionData;
		ondone: (answer: Answer | undefined) => void;
	}
	let { post, about, reported, refused, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.reporting);

	type Wrong = Partial<Pick<Exclude<ActionData, null>, 'fault' | 'words' | 'minutes'>> & {
		report?: Exclude<ActionData, null>['report'] | 'failed';
	};
	let latest = $state<Wrong>();
	const wrong = $derived(latest ?? refused ?? undefined);
	let fault = $state(untrack(() => refused?.fault as Fault | undefined));
	const error = $derived.by(() => {
		if (!wrong?.report) return undefined;
		if (wrong.report === 'too-many') return t.wrong.tooMany(wrong.minutes ?? 60);
		if (wrong.report === 'long') return i18n.t.comments.long(LONGEST_REPORT);
		return t.wrong[wrong.report];
	});

	let whole = $state<HTMLElement>();
	let busy = $state(false);
	// It took the place of the flag that was pressed.
	$effect(() => whole?.focus());

	const cancel = () => void leave(post, about, 'report');

	const send: SubmitFunction = ({ cancel: stop }) => {
		if (busy) return stop();
		busy = true;
		// This box is gone by the time the page is there again.
		const did = ondone;
		return async ({ result, update }) => {
			if (result.type === 'success') {
				await bring(post);
				did(readAnswer(result.data));
				await focusOn(`reported-${String(about)}`);
			} else if (result.type === 'failure' && result.data && 'report' in result.data) {
				latest = result.data as Wrong;
				const field = latest.report === 'fault' ? 'input' : 'input[name="words"]';
				whole?.querySelector<HTMLElement>(field)?.focus();
			} else if (result.type === 'error' && !result.status) {
				latest = { report: 'failed' };
			} else {
				// What it was about is gone, or they are signed out.
				await update();
				if (result.type === 'failure') await refreshAll();
			}
			busy = false;
		};
	};
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent) => {
		if (event.key === 'Escape' && !reported) cancel();
	}}
/>

{#if reported}
	<p class="reported" id="reported-{about}" tabindex="-1">
		<IconFlag size={20} aria-hidden="true" />{t[reported]}
	</p>
{:else}
	<div bind:this={whole} class="asking" role="group" aria-labelledby="report-title" tabindex="-1">
		<form method="POST" action="?/report&report={about}" use:enhance={send}>
			{#if about !== 'post'}<input type="hidden" name="id" value={about} />{/if}
			<fieldset aria-describedby={error ? 'report-error' : undefined}>
				<legend id="report-title">{t.ask}</legend>
				{#each FAULTS as one (one)}
					<label>
						<input
							class="read-out"
							type="radio"
							name="fault"
							value={one}
							bind:group={fault}
							onchange={() => (latest = {})}
						/>
						{t.faults[one]}
					</label>
				{/each}
			</fieldset>
			<label class="more">
				{t.words}
				<input
					class="words"
					name="words"
					maxlength={LONGEST_REPORT}
					autocomplete="off"
					value={refused?.words ?? ''}
					aria-invalid={wrong?.report === 'words' || wrong?.report === 'long'}
					aria-describedby={error ? 'report-error' : 'report-who'}
				/>
			</label>
			{#if error}
				<p id="report-error" class="error" role="alert">
					<IconAlert size={20} aria-hidden="true" />{error}
				</p>
			{/if}
			<p id="report-who" class="who">{t.who}</p>
			<div class="send">
				<button class="button" aria-disabled={busy}>{t.send}</button>
				<a
					class="text-link"
					href={askAddress(post)}
					onclick={(event) => {
						event.preventDefault();
						cancel();
					}}
				>
					{i18n.t.profile.cancel}
				</a>
			</div>
		</form>
	</div>
{/if}

<style>
	.asking {
		width: 100%;
		margin-top: 8px;
	}

	.asking:focus-visible,
	.reported:focus-visible {
		outline: none;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 8px;
		padding: 0;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	fieldset label {
		position: relative;
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 8px 14px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
		cursor: pointer;
	}

	fieldset label:hover {
		border-color: var(--border-hover);
		background: var(--surface-2-hover);
	}

	fieldset label:has(:checked) {
		border-color: var(--violet);
		background: var(--violet-soft);
	}

	fieldset label:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.more {
		max-width: 720px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.who {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.send {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 20px;
	}

	.button {
		min-height: 48px;
		font-size: 16px;
	}

	.reported,
	.error {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
	}

	.reported {
		color: var(--text-2);
	}

	.error {
		color: var(--danger);
		font-weight: 600;
	}

	.reported > :global(svg),
	.error > :global(svg) {
		flex: none;
		margin-top: 1px;
	}
</style>
