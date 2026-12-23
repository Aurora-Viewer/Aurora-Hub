<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import type { SubmitFunction } from '$app/forms';
	import { enhance } from '$app/forms';
	import { blogPostAddress, type BlogPlace } from '#lib/address.ts';
	import type { BlogPage, BlogRefusal } from '#lib/blog.ts';
	import Asking from '#lib/components/Asking.svelte';
	import { readDay } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// Now, or at a day and an hour. Its fields belong to the form of the two other cards, which goes
	// with them; what takes a post back has forms of its own.
	interface Props {
		post: BlogPage;
		/** The form of the settings. */
		form: string;
		later: boolean;
		day: string;
		time: string;
		today: string;
		/** When it comes, for one that is scheduled. */
		planned: { day: string; time: string } | undefined;
		why: BlogRefusal | undefined;
		did: 'published' | 'scheduled' | undefined;
		ask: BlogPlace['ask'];
		busy: boolean;
		/** What is not saved yet is saved first. */
		send: SubmitFunction;
	}
	let {
		post,
		form,
		later = $bindable(),
		day = $bindable(),
		time = $bindable(),
		today,
		planned,
		why,
		did,
		ask = $bindable(),
		busy,
		send
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
	const w = $derived(t.when);

	const whole = $derived(post.versions[0]?.whole ?? false);
	const others = $derived(
		post.versions.filter((one, index) => index > 0 && !one.whole).map((one) => one.language)
	);
	const wrong = $derived(
		why && ['day', 'time', 'past', 'title', 'text'].includes(why) ? why : undefined
	);
	/** A question, before everyone sees it. It closes when the post changes. */
	let sure = $derived.by(() => {
		void post.state;
		return false;
	});
	let yes = $state<HTMLElement>();
	$effect(() => yes?.focus());
	const label = $derived.by(() => {
		if (!later) return w.publish;
		return post.state === 'scheduled' ? w.move : w.schedule;
	});
	/** Nothing to save. */
	const same = $derived(later && day === planned?.day && time === planned.time);
	const publishing = '?/publish&step=publish';
	const here = $derived(blogPostAddress(post.id, { step: 'publish' }));
</script>

<svelte:window
	onkeydown={({ key }) => {
		if (key === 'Escape') sure = false;
	}}
/>

<section class="card" aria-labelledby="when">
	<h2 id="when">{w.title}</h2>
	<div class="result" role="status">
		{#if post.state === 'published' && post.publishedAt}
			<p><IconDone size={20} aria-hidden="true" />{w.out(post.publishedAt)}</p>
		{:else if did === 'scheduled' && same}
			<p><IconDone size={20} aria-hidden="true" />{w.done}</p>
		{/if}
	</div>
	{#if post.state === 'published'}
		<p class="hint">{w.atOnce}</p>
	{:else}
		<fieldset>
			<legend class="read-out">{w.title}</legend>
			<label class="chip">
				<input
					{form}
					class="read-out"
					type="radio"
					name="when"
					value="now"
					checked={!later}
					onchange={() => (later = false)}
				/>{w.now}
			</label>
			<label class="chip">
				<input
					{form}
					class="read-out"
					type="radio"
					name="when"
					value="later"
					checked={later}
					onchange={() => {
						later = true;
						sure = false;
					}}
				/>{w.later}
			</label>
		</fieldset>
		<div class="line">
			<div class="field">
				<label for="day">{w.day}</label>
				<input
					{form}
					id="day"
					class="words"
					type="date"
					name="day"
					min={today}
					bind:value={day}
					aria-invalid={wrong === 'day' || wrong === 'past'}
					aria-describedby={wrong ? 'when-wrong' : 'when-hint'}
				/>
			</div>
			<div class="field">
				<label for="time">{w.time}</label>
				<input
					{form}
					id="time"
					class="words"
					type="time"
					name="time"
					bind:value={time}
					aria-invalid={wrong === 'time' || wrong === 'past'}
					aria-describedby={wrong ? 'when-wrong' : 'when-hint'}
				/>
			</div>
			{#if readDay(day) && day >= today && time}<p id="when-hint" class="hint">
					{w.coming(day, time)}
				</p>{/if}
		</div>
		{#if wrong}
			<p id="when-wrong" class="wrong" role="alert">
				<IconAlert size={20} aria-hidden="true" />{t.wrong[wrong]}
			</p>
		{/if}
		{#if !whole}
			<p class="hint">
				{w.incomplete}
				<a href={blogPostAddress(post.id)}>{w.write}</a>
			</p>
		{:else}
			{#if others.length > 0}
				<p class="hint">{w.notWhole(others.map((one) => t.languages[one]))}</p>
			{/if}
			{#if sure}
				<div class="sure" role="group" aria-labelledby="sure">
					<p id="sure">{w.ask}</p>
					<p class="hint">{w.askHint}</p>
					<div class="buttons">
						<button
							bind:this={yes}
							{form}
							class="button"
							formaction={publishing}
							aria-disabled={busy}
						>
							{w.yes}
						</button>
						<button type="button" class="text-link" onclick={() => (sure = false)}>
							{w.cancel}
						</button>
					</div>
				</div>
			{:else}
				<button
					{form}
					class="button"
					class:same
					formaction={publishing}
					aria-disabled={busy}
					onclick={(event) => {
						if (later) return;
						event.preventDefault();
						sure = true;
					}}
				>
					{label}
				</button>
			{/if}
		{/if}
	{/if}

	<div class="back">
		{#if post.state === 'scheduled'}
			<form method="POST" action="?/unpublish&step=publish" use:enhance={send}>
				<button class="text-link">{t.unpublish.cancel}</button>
			</form>
		{:else}
			{@const [name, words, action] =
				post.state === 'published'
					? (['unpublish', t.unpublish, '?/unpublish&step=publish'] as const)
					: (['remove', t.remove, '?/remove&step=publish'] as const)}
			{#if ask === name}
				<Asking
					question={words.ask}
					yes={words.yes}
					{action}
					{send}
					cancel={here}
					oncancel={() => (ask = undefined)}
				>
					{#if 'hint' in words}<p class="hint wide">{words.hint}</p>{/if}
				</Asking>
			{:else}
				<a
					class="text-link"
					class:destroys={name === 'remove'}
					href={blogPostAddress(post.id, { step: 'publish', ask: name })}
					onclick={(event) => {
						event.preventDefault();
						ask = name;
					}}
				>
					{words.open}
				</a>
			{/if}
		{/if}
	</div>
</section>

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	h2 {
		font-size: 19px;
		line-height: 28px;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	fieldset {
		min-width: 0;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.chip {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 48px;
		padding-inline: 12px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
		text-align: center;
		cursor: pointer;
	}

	.chip:hover {
		border-color: var(--border-hover);
		color: var(--text);
	}

	.chip:has(:checked) {
		border-color: var(--violet);
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.chip:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	/* Only for later. */
	.card:not(:has([value='later']:checked)) .line {
		display: none;
	}

	.line {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
		gap: 12px;
	}

	.line .hint {
		grid-column: 1 / -1;
	}

	.field {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.field label {
		font-weight: 600;
	}

	.field input {
		height: 50px;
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
		gap: 8px 20px;
		margin-top: 12px;
	}

	/* Without JavaScript, the page does not know that it changed. */
	@media (scripting: enabled) {
		.same {
			display: none;
		}
	}

	.back {
		padding-top: 8px;
		border-top: 1px solid var(--divider);
	}

	/* A line of 44 px, for a finger: the card ends where its text does. */
	.back > a,
	.back > form {
		margin-bottom: -12px;
	}

	.back button {
		margin-left: -4px;
	}

	.destroys {
		color: var(--danger);
	}

	.wide {
		flex-basis: 100%;
	}

	@media (max-width: 700px) {
		.card {
			padding: 20px 16px;
		}
	}
</style>
