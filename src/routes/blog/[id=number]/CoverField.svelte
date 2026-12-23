<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconPicture from '@tabler/icons-svelte/icons/photo-plus';
	import { LONGEST_DESCRIPTION } from '#lib/blog.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { PICTURE_TYPES, shrink } from '#lib/writing/shrink.ts';

	// The picture on top of a post, and what it shows. It is sent as soon as it is chosen.
	interface Props {
		/** The number of the one it has. Empty without one. */
		id: string;
		/** A new one, until the hub has it. */
		file: File | undefined;
		says: string;
		/** The hub could not read it. */
		wrong: string | undefined;
		onchange: () => void;
	}
	let {
		id = $bindable(),
		file = $bindable(),
		says = $bindable(),
		wrong,
		onchange
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog.cover);

	let files: HTMLInputElement;
	let dropping = $state(false);
	let unread = $state('');
	/** The one that was just taken out. */
	let before = $state('');
	const from = $derived.by(() => {
		if (file) return URL.createObjectURL(file);
		return id ? resolve('/pictures/[id=uuid]/[size=size]', { id, size: 'large' }) : '';
	});
	$effect(() => {
		const shown = from;
		return () => {
			if (shown.startsWith('blob:')) URL.revokeObjectURL(shown);
		};
	});
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	async function choose(chosen: File | undefined) {
		dropping = false;
		if (!chosen) return;
		const made = await shrink(chosen);
		unread = made ? '' : i18n.t.editor.wrongPicture(chosen.name);
		if (!made) return;
		before = '';
		file = made;
		onchange();
	}
	function remove() {
		before = id;
		id = '';
		file = undefined;
		onchange();
	}
	function putBack() {
		id = before;
		before = '';
		onchange();
	}
</script>

<div
	class="cover"
	role="group"
	aria-label={t.label}
	ondragover={(event) => {
		if (!event.dataTransfer?.types.includes('Files')) return;
		event.preventDefault();
		dropping = true;
	}}
	ondragleave={() => (dropping = false)}
	ondrop={(event) => {
		event.preventDefault();
		void choose(event.dataTransfer?.files[0]);
	}}
>
	<input type="hidden" name="cover-id" value={id} />
	<!-- No name: the page adds the file once it is ready. -->
	<input
		bind:this={files}
		type="file"
		accept={PICTURE_TYPES}
		hidden
		onchange={(event) => {
			void choose(event.currentTarget.files?.[0]);
			event.currentTarget.value = '';
		}}
	/>
	{#if from}
		<img src={from} alt={says || t.label} class:dropping />
		{#if ready}
			<div class="buttons">
				<button
					type="button"
					class="text-link"
					onclick={() => {
						files.click();
					}}
				>
					{t.replace}
				</button>
				<button type="button" class="text-link" onclick={remove}>{t.remove}</button>
			</div>
		{/if}
	{:else if ready}
		<button
			type="button"
			class="none"
			class:dropping
			onclick={() => {
				files.click();
			}}
		>
			<IconPicture size={26} aria-hidden="true" />
			<strong>{t.none}</strong>
			<span>{t.hint}</span>
		</button>
	{/if}
	<noscript>
		<p class="plain">
			<label>{t.none} <input type="file" name="cover" accept={PICTURE_TYPES} /></label>
			{#if id}<label><input type="checkbox" name="cover-gone" value="yes" /> {t.remove}</label>{/if}
		</p>
	</noscript>
	<div class="result" role="status">
		{#if before && !from}
			<p>{t.removed}</p>
			<button type="button" class="text-link" onclick={putBack}>{t.undo}</button>
		{/if}
	</div>
	{#if unread || wrong}
		<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{unread || wrong}</p>
	{/if}
</div>
{#if from}
	<div class="field">
		<label for="cover-says">{t.says}</label>
		<input
			id="cover-says"
			class="words"
			name="cover-says"
			type="text"
			autocomplete="off"
			maxlength={LONGEST_DESCRIPTION}
			aria-describedby="cover-hint"
			bind:value={says}
		/>
		<p id="cover-hint" class="hint">{t.saysHint}</p>
	</div>
{:else}
	<input type="hidden" name="cover-says" value={says} />
{/if}

<style>
	img {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius);
		object-fit: cover;
	}

	img.dropping {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.buttons {
		display: flex;
		gap: 16px;
		margin-left: -4px;
	}

	.none {
		width: 100%;
		min-height: 150px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		padding: 16px;
		border: 1px dashed var(--border-hover);
		border-radius: var(--radius);
		background: var(--field);
		color: var(--text-2);
		cursor: pointer;
	}

	.none:hover,
	.none.dropping {
		border-color: var(--violet);
		background: var(--violet-soft);
	}

	.none strong {
		color: var(--text);
		font-weight: 600;
	}

	.none span {
		font-size: 15px;
		line-height: 22px;
		text-wrap: balance;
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
</style>
