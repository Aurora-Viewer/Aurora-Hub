<script lang="ts">
	import IconDone from '@tabler/icons-svelte/icons/check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { entryAddress } from '#lib/address.ts';
	import { callEntry, type ArchiveRow } from '#lib/archive.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import PriorityLabel from '#lib/components/PriorityLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';

	// An entry of the archive, in one line of the list: what it is, and the one thing to do with it.
	let { entry, send }: { entry: ArchiveRow; send: SubmitFunction } = $props();
	const i18n = getI18n();
	const name = $derived(callEntry(entry.number));
	const meta = $derived([
		name,
		i18n.t.tasks.columns[entry.column],
		...(entry.epic ? [entry.epic] : []),
		...entry.labels
	]);
</script>

<article aria-labelledby="entry-{entry.number}">
	<div class="text">
		<h3 id="entry-{entry.number}">
			<!-- The link covers the whole line; the button stays above it. -->
			<a href={entryAddress(entry.number)}>{entry.title}</a>
		</h3>
		<MetaLine>
			{#each meta as fact, turn (turn)}<span>{fact}</span>{/each}
		</MetaLine>
	</div>
	<div class="signal"><PriorityLabel priority={entry.priority} /></div>
	<form method="POST" action="?/done" use:enhance={send}>
		<input type="hidden" name="entry" value={entry.number} />
		<button class="button quiet">
			<IconDone size={18} aria-hidden="true" />{i18n.t.archive.done}
			<span class="read-out">{name}</span>
		</button>
	</form>
</article>

<style>
	article {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 100px auto;
		align-items: center;
		gap: 8px 24px;
		padding: 14px 16px;
		border-radius: var(--radius-card);
		transition: background-color 0.12s;
	}

	article:hover {
		background: var(--surface);
	}

	.text {
		min-width: 0;
	}

	h3 {
		font-size: 16px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	h3 a {
		color: var(--text);
	}

	h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius-card);
	}

	h3 a:focus-visible {
		outline: none;
	}

	h3 a:focus-visible::after {
		outline: 3px solid var(--focus);
		outline-offset: -3px;
	}

	.signal {
		font-size: 15px;
		line-height: 22px;
	}

	form {
		position: relative;
	}

	button {
		min-height: 44px;
		padding: 6px 16px;
		font-size: 16px;
		line-height: 24px;
	}

	@media (max-width: 700px) {
		article {
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.text {
			grid-column: 1 / -1;
		}
	}
</style>
