<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Look } from './looks.ts';

	// What a list says when it has nothing: why, and what to do about it.
	interface Props {
		icon: Look['icon'];
		title: string;
		/** Not there while what it proposes cannot be done. */
		text: string | undefined;
		/** The title is already said elsewhere, for screen readers. */
		said?: boolean;
		children?: Snippet;
	}
	let { icon: Icon, title, text, said = false, children }: Props = $props();
</script>

<div class="empty">
	<span class="icon"><Icon size={26} aria-hidden="true" /></span>
	<div class="text">
		<p class="title" aria-hidden={said ? 'true' : undefined}>{title}</p>
		{#if text}<p>{text}</p>{/if}
		{#if children}<div class="actions">{@render children()}</div>{/if}
	</div>
</div>

<style>
	.empty {
		display: flex;
		align-items: flex-start;
		gap: 20px;
		padding: 28px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.icon {
		flex: none;
		width: 52px;
		height: 52px;
		display: grid;
		place-items: center;
		border-radius: var(--radius-card);
		background: var(--surface-2);
		color: var(--text-2);
	}

	.text {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		color: var(--text-2);
	}

	.title {
		color: var(--text);
		font-size: 22px;
		line-height: 30px;
		font-weight: 600;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
		margin-top: 8px;
	}

	.actions:empty {
		display: none;
	}

	@media (max-width: 700px) {
		.empty {
			flex-direction: column;
			padding: 24px;
		}
	}
</style>
