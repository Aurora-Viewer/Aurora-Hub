<script lang="ts">
	import IconMore from '@tabler/icons-svelte/icons/dots';
	import type { Snippet } from 'svelte';

	// What is done less often, behind three dots. It opens without JavaScript too; with it, Escape and
	// a press elsewhere close it.
	interface Props {
		/** What a screen reader calls it. */
		label: string;
		title: string;
		children: Snippet<[close: () => void]>;
	}
	let { label, title, children }: Props = $props();

	let open = $state(false);
	let whole = $state<HTMLDetailsElement>();
	let face = $state<HTMLElement>();
	const close = () => {
		open = false;
	};

	/** The browser says that it is open a moment after it is: a quick Escape does not wait for that. */
	function closeOnEscape({ key }: KeyboardEvent) {
		if (key !== 'Escape' || !whole?.open) return;
		whole.open = false;
		face?.focus();
	}

	$effect(() => {
		if (!open) return;
		const closeElsewhere = ({ target }: Event) => {
			if (target instanceof Node && !whole?.contains(target)) open = false;
		};
		addEventListener('pointerdown', closeElsewhere);
		addEventListener('focusin', closeElsewhere);
		addEventListener('keydown', closeOnEscape);
		return () => {
			removeEventListener('pointerdown', closeElsewhere);
			removeEventListener('focusin', closeElsewhere);
			removeEventListener('keydown', closeOnEscape);
		};
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<details bind:this={whole} bind:open onkeydown={closeOnEscape}>
	<summary bind:this={face} aria-label={label} {title}>
		<IconMore size={20} aria-hidden="true" />
	</summary>
	<div class="panel">{@render children(close)}</div>
</details>

<style>
	details {
		position: relative;
	}

	summary {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		color: var(--text-3);
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary:hover,
	details[open] summary {
		background: var(--surface-2);
		color: var(--text);
	}

	.panel {
		position: absolute;
		top: 100%;
		right: 0;
		z-index: 2;
		width: max-content;
		min-width: 220px;
		max-width: min(300px, 80vw);
		padding: 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
		background: var(--surface);
	}
</style>
