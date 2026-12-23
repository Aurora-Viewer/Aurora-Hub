<script lang="ts">
	import { onMount } from 'svelte';
	import IconRemove from '@tabler/icons-svelte/icons/x';
	import { LONGEST_TAG, MOST_TAGS, readTags } from '#lib/blog.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// A few free words. Without JavaScript, one line with commas between them.
	interface Props {
		tags: string[];
		onchange: () => void;
	}
	let { tags = $bindable(), onchange }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog.tags);

	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	let typed = $state('');
	let field = $state<HTMLInputElement>();

	function add() {
		const longer = readTags([...tags, typed]);
		typed = '';
		if (longer.length === tags.length) return;
		tags = longer;
		onchange();
	}
	function remove(gone: string) {
		tags = tags.filter((tag) => tag !== gone);
		onchange();
		field?.focus();
	}
</script>

<div class="field">
	<label for="tags">{t.label}</label>
	{#if !ready}
		<input
			id="tags"
			class="words"
			name="tag"
			autocomplete="off"
			value={tags.join(', ')}
			aria-describedby="tags-hint"
		/>
	{:else}
		{#if tags.length > 0}
			<ul>
				{#each tags as tag (tag)}
					<li>
						<input type="hidden" name="tag" value={tag} />{tag}
						<button
							type="button"
							aria-label={t.remove(tag)}
							title={t.remove(tag)}
							onclick={() => {
								remove(tag);
							}}
						>
							<IconRemove size={16} aria-hidden="true" />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if tags.length < MOST_TAGS}
			<div class="add">
				<input
					bind:this={field}
					id="tags"
					class="words"
					autocomplete="off"
					maxlength={LONGEST_TAG}
					aria-describedby="tags-hint"
					bind:value={typed}
					oninput={(event) => {
						// It is not a tag yet.
						event.stopPropagation();
						if (/[,、，]$/.test(typed)) add();
					}}
					onkeydown={(event) => {
						if (event.key !== 'Enter' || event.isComposing) return;
						event.preventDefault();
						add();
					}}
					onblur={add}
				/>
				{#if typed.trim()}
					<button type="button" class="button quiet" onclick={add}>{t.add}</button>
				{/if}
			</div>
		{/if}
	{/if}
	<p id="tags-hint" class="hint">{t.hint}<noscript>{` ${t.commas}`}</noscript></p>
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	label {
		font-weight: 600;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	li {
		display: flex;
		align-items: center;
		min-height: 36px;
		padding-left: 12px;
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: 15px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	li button {
		width: 36px;
		height: 36px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	li button:hover {
		background: var(--surface-2-hover);
		color: var(--text);
	}

	.add {
		display: flex;
		gap: 8px;
	}

	.add .button {
		min-height: 50px;
		padding-inline: 18px;
		font-size: 16px;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}
</style>
