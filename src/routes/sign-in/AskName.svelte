<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconArrow from '@tabler/icons-svelte/icons/arrow-right';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import IconLock from '@tabler/icons-svelte/icons/lock';
	import type { Reason } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { ActionData } from './$types';

	interface Props {
		form: ActionData;
		rest: string;
		to: string;
		why: Reason | undefined;
		focus: boolean;
	}
	let { form, rest, to, why, focus }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.signIn);

	let field = $state<HTMLInputElement>();
	// Bound, so that what is typed before the page is ready stays.
	let name = $state(untrack(() => form?.name ?? ''));
	let sending = $state(false);
	const error = $derived.by(() => {
		switch (form?.why) {
			case 'empty':
				return t.empty;
			case 'format':
				return t.format;
			case 'unknown':
				return t.unknown(form.name.trim());
			case 'away':
				return t.away;
			case 'too-many':
				return t.tooMany(form.minutes);
			default:
				return undefined;
		}
	});
	// "away" and "too many" are not the name's fault.
	const nameIsWrong = $derived(
		form?.why === 'empty' || form?.why === 'format' || form?.why === 'unknown'
	);
</script>

<p class="step">{t.step(1)}</p>
<h1 id="sign-in-title">{t.title}</h1>
<p class="intro">
	{#if why === 'contact'}
		<span>{t.toContact}</span>
	{:else if why}
		<span>
			{{ vote: t.toVote, follow: t.toFollow, comment: t.toComment, post: t.toPost }[why][
				/^\/ideas\/|[?&]kind=idea\b/.test(to) ? 'idea' : 'problem'
			]}
		</span>
	{/if}
	{t.intro}
</p>

<form
	method="POST"
	action="?/send{rest}"
	novalidate
	use:enhance={({ cancel }) => {
		if (sending) return cancel();
		sending = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			sending = false;
			if (result.type === 'failure') field?.focus();
		};
	}}
>
	<div class="field">
		<label for="name">{t.name}</label>
		<!-- Only after "Change": the person comes back to this field. -->
		<!-- svelte-ignore a11y_autofocus -->
		<input
			bind:this={field}
			autofocus={focus}
			id="name"
			name="name"
			type="text"
			autocomplete="username"
			autocapitalize="none"
			spellcheck="false"
			maxlength="70"
			placeholder={t.nameExample}
			bind:value={name}
			readonly={sending}
			aria-invalid={nameIsWrong}
			aria-describedby={error ? 'name-error name-hint' : 'name-hint'}
		/>
		{#if error && !sending}
			<p id="name-error" class="wrong" role="alert">
				<IconAlert size={20} aria-hidden="true" /><span>{error}</span>
			</p>
		{/if}
		<p id="name-hint" class="hint">{t.nameHint}</p>
	</div>
	<button class="button wide" aria-disabled={sending}>
		{#if sending}
			<IconLoader class="spin" size={20} aria-hidden="true" />{t.sending}
		{:else}
			{t.send}<IconArrow size={20} aria-hidden="true" />
		{/if}
	</button>
	<p class="read-out" role="status">{sending ? t.sending : ''}</p>
</form>

<p class="promise"><IconLock size={18} aria-hidden="true" />{t.noPassword}</p>
<p class="looking">
	{t.justLooking}
	<a class="text-link" href={resolve('/[board=board]', { board: 'problems' })}>{t.browse}</a>
</p>

<style>
	.intro span {
		display: block;
	}

	input {
		width: 100%;
		height: 56px;
		padding-inline: 18px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 19px;
		font-weight: 500;
	}

	input::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	input:hover {
		border-color: var(--border-hover);
	}

	input:focus {
		border-color: var(--violet);
	}

	input[aria-invalid='true'] {
		border-color: var(--danger);
	}

	.hint,
	.promise,
	.looking {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.promise {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 16px;
	}

	.promise > :global(svg) {
		color: var(--text-3);
	}

	.looking {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 6px;
		margin-top: 32px;
		padding-top: 16px;
		border-top: 1px solid var(--divider);
	}
</style>
