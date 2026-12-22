<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconArrow from '@tabler/icons-svelte/icons/arrow-right';
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconInfo from '@tabler/icons-svelte/icons/info-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import IconRefresh from '@tabler/icons-svelte/icons/refresh';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { ActionData, PageData } from './$types';

	interface Props {
		sent: NonNullable<PageData['sent']>;
		form: ActionData;
		rest: string;
		onchange: () => void;
	}
	let { sent, form, rest, onchange }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.signIn);

	/** Before someone may ask for another code. */
	const PAUSE = 30_000;
	const PLACES = [0, 1, 2, 3, 4, 5];

	let code = $state('');
	let busy = $state<'check' | 'again'>();
	let help = $state(false);
	let field = $state<HTMLInputElement>();
	let checkForm = $state<HTMLFormElement>();

	// The server says how much time is left; this PC only counts from there.
	let now = $state(Date.now());
	const received = $derived.by(() => {
		void sent;
		return Date.now();
	});
	$effect(() => {
		const tick = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(tick);
	});
	const passed = $derived(Math.max(0, now - received));
	const pause = $derived(Math.ceil((PAUSE - sent.since - passed) / 1000));
	const left = $derived(Math.ceil((sent.left - passed) / 1000));
	const stage = $derived(left <= 0 ? 'over' : sent.state);
	const clock = (seconds: number) =>
		`${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;

	const error = $derived.by(() => {
		if (form?.why === 'away') return t.away;
		if (form?.why === 'too-many') return t.tooMany(form.minutes);
		if (stage === 'locked') return t.locked;
		if (stage === 'over') return t.over;
		if (form?.why === 'short') return t.short;
		if (form?.why === 'wrong') return t.wrong;
		return undefined;
	});
	const codeIsWrong = $derived(
		stage === 'open' && (form?.why === 'short' || form?.why === 'wrong')
	);

	function submit(what: 'check' | 'again'): SubmitFunction {
		return ({ cancel }) => {
			if (busy) return cancel();
			busy = what;
			return async ({ result, update }) => {
				await update({ reset: false });
				// A refusal may have locked the code: the server knows.
				if (result.type === 'failure') await refreshAll();
				busy = undefined;
				if (result.type === 'redirect') return;
				code = '';
				help = false;
				field?.focus();
			};
		};
	}

	function read() {
		if (!field) return;
		code = field.value.normalize('NFKC').replace(/\D/g, '').slice(0, 6);
		field.value = code;
		if (code.length === 6) checkForm?.requestSubmit();
	}
	/** "Where you're signed in" names the country: src/lib/server/sign-in/device.ts. */
	let zone = $state('');
	onMount(() => {
		zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		// It may have been typed before the page was ready.
		void tick().then(read);
	});
</script>

<p class="step">{t.step(2)}</p>
<h1 id="sign-in-title">{t.checkChat}</h1>
<form class="sent-to" method="POST" action="?/change{rest}" use:enhance onsubmit={onchange}>
	{t.sentTo} <strong>{sent.username}</strong>
	<span aria-hidden="true">·</span>
	<button class="text-link" aria-label={t.changeName}>{t.change}</button>
</form>

<form
	bind:this={checkForm}
	id="check"
	method="POST"
	action="?/check{rest}"
	novalidate
	use:enhance={submit('check')}
>
	<input type="hidden" name="zone" value={zone} />
	<div class="field">
		<label for="code">{t.code}</label>
		<!-- One field, drawn as six boxes: pasting and phones' suggestions work as usual. -->
		<div class="boxes" class:off={stage !== 'open'} class:red={codeIsWrong}>
			{#each PLACES as place (place)}
				<span aria-hidden="true" class:next={place === Math.min(code.length, 5)}>
					{code[place] ?? ''}
				</span>
			{/each}
			<!-- The person has just asked for a code: this is where they are. -->
			<!-- svelte-ignore a11y_autofocus -->
			<input
				bind:this={field}
				autofocus
				id="code"
				name="code"
				type="text"
				inputmode="numeric"
				autocomplete="one-time-code"
				spellcheck="false"
				bind:value={code}
				oninput={read}
				readonly={busy === 'check'}
				disabled={stage !== 'open'}
				aria-invalid={codeIsWrong}
				aria-describedby={error ? 'code-error' : undefined}
			/>
		</div>
		{#if error && !busy}
			<p id="code-error" class="wrong" role="alert">
				<IconAlert size={20} aria-hidden="true" /><span>
					{error}
					{#if stage === 'open' && form?.why === 'wrong'}<br />{t.triesLeft(form.triesLeft)}{/if}
				</span>
			</p>
		{/if}
	</div>
	{#if stage === 'open'}
		<button class="button wide" aria-disabled={busy === 'check'}>
			{#if busy === 'check'}
				<IconLoader class="spin" size={20} aria-hidden="true" />{t.checking}
			{:else}
				{t.submit}<IconArrow size={20} aria-hidden="true" />
			{/if}
		</button>
	{/if}
</form>

<form method="POST" action="?/again{rest}" use:enhance={submit('again')}>
	{#if stage === 'locked'}
		<button class="button wide" disabled>{t.againIn(clock(left))}</button>
	{:else if stage === 'over'}
		<button class="button wide" aria-disabled={busy === 'again'}>
			{#if busy === 'again'}
				<IconLoader class="spin" size={20} aria-hidden="true" />{t.sending}
			{:else}
				{t.again}<IconRefresh size={20} aria-hidden="true" />
			{/if}
		</button>
	{:else}
		<div class="again">
			<button
				class="text-link"
				type="button"
				aria-expanded={help}
				aria-controls="help"
				onclick={() => (help = !help)}
			>
				{t.notReceived}<span class="chevron" class:up={help}><IconDown size={18} /></span>
			</button>
			{#if pause > 0}
				<span class="wait">{t.againIn(clock(pause))}</span>
			{:else}
				<button class="text-link" aria-disabled={busy === 'again'}>
					{busy === 'again' ? t.sending : t.again}
				</button>
			{/if}
		</div>
	{/if}
</form>
<p id="help" class="note" hidden={!help || stage !== 'open'}>
	<IconInfo size={20} aria-hidden="true" /><span>{t.help}</span>
</p>
<div role="status">
	{#if form?.again && !busy && stage === 'open'}
		<p class="note done"><IconDone size={20} aria-hidden="true" /><span>{t.sentAgain}</span></p>
	{:else if busy}
		<p class="read-out">{busy === 'check' ? t.checking : t.sending}</p>
	{/if}
</div>

<style>
	.sent-to {
		margin-top: 8px;
		color: var(--text-2);
	}

	.sent-to strong {
		color: var(--text);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.sent-to .text-link {
		margin-block: -9px;
		font-size: 17px;
	}

	.boxes {
		position: relative;
		display: flex;
		gap: 8px;
	}

	.boxes span {
		flex: 1 1 0;
		min-width: 0;
		max-width: 56px;
		height: 64px;
		display: grid;
		place-items: center;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 28px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.boxes span:nth-child(3) {
		margin-right: 12px;
	}

	.boxes:focus-within .next {
		border-color: var(--violet);
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.boxes.red span {
		border-color: var(--danger);
	}

	.boxes.off span {
		opacity: 0.5;
	}

	.boxes input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		color: transparent;
		caret-color: transparent;
		cursor: text;
	}

	.boxes input:focus-visible {
		outline: none;
	}

	.boxes input::selection {
		background: transparent;
	}

	.boxes input:disabled {
		cursor: default;
	}

	.again {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 16px;
		margin: 12px 0 0 -4px;
	}

	.wait {
		padding: 9px 4px;
		color: var(--text-3);
		font-size: 16px;
		font-variant-numeric: tabular-nums;
	}

	.chevron {
		display: inline-flex;
	}

	.up {
		transform: rotate(180deg);
	}

	.note:not([hidden]) {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		margin-top: 4px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 24px;
	}

	.note > :global(svg) {
		margin-top: 2px;
		color: var(--text-3);
	}

	.done > :global(svg) {
		color: var(--success);
	}

	@media (max-width: 520px) {
		.boxes span {
			height: 56px;
		}
	}
</style>
