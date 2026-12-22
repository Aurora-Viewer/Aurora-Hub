<script lang="ts">
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';

	// A button of the header, and what opens under it. Escape, a press elsewhere and a new page
	// close it.
	interface Props {
		id: string;
		/** What the button says, when its face is only an icon. */
		label?: string;
		face: Snippet;
		children: Snippet;
		width: number;
		/** On a phone, it takes the whole width under the header. */
		sheet?: boolean;
	}
	let { id, label, face, children, width, sheet = false }: Props = $props();

	let open = $state(false);
	let whole = $state<HTMLDivElement>();
	let button = $state<HTMLButtonElement>();

	afterNavigate(() => {
		open = false;
	});

	function closeOnEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !open) return;
		event.stopPropagation();
		open = false;
		button?.focus();
	}

	function closeOutside(event: Event) {
		if (event.target instanceof Node && !whole?.contains(event.target)) open = false;
	}
</script>

<svelte:window onpointerdown={closeOutside} onfocusin={closeOutside} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={whole} class="whole" class:sheet onkeydown={closeOnEscape}>
	<button
		bind:this={button}
		type="button"
		class:square={label}
		aria-expanded={open}
		aria-controls={id}
		aria-label={label}
		title={label}
		onclick={() => (open = !open)}
	>
		{@render face()}
	</button>
	<div {id} class="panel" hidden={!open} style:--width="{width}px">{@render children()}</div>
</div>

<style>
	.whole {
		position: relative;
		min-width: 0;
	}

	button {
		max-width: 100%;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding: 4px 14px 4px 4px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		text-align: left;
		cursor: pointer;
	}

	.square {
		position: relative;
		width: 48px;
		justify-content: center;
		padding: 0;
	}

	button:hover,
	button[aria-expanded='true'] {
		background: var(--surface-2);
	}

	.panel {
		position: absolute;
		z-index: 1;
		top: calc(100% + 8px);
		right: 0;
		width: var(--width);
		max-height: calc(100dvh - 96px);
		overflow-y: auto;
		padding: 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	@media (max-width: 699.98px) {
		.sheet {
			position: static;
		}

		.sheet .panel {
			top: calc(100% + 1px);
			left: 0;
			width: auto;
			border-width: 0 0 1px;
			border-radius: 0;
		}
	}
</style>
