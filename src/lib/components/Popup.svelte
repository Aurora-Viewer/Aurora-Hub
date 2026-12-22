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
		/** The side of the button it lines up with. */
		side?: 'left' | 'right';
		/** The mouse opens it too, without a press. */
		hover?: boolean;
	}
	let {
		id,
		label,
		face,
		children,
		width,
		sheet = false,
		side = 'right',
		hover = false
	}: Props = $props();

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

	// The mouse may leave for a moment on its way to the panel.
	let leaving: ReturnType<typeof setTimeout> | undefined;
	const isMouse = (event: MouseEvent) =>
		event instanceof PointerEvent && event.pointerType === 'mouse';
	function enter(event: PointerEvent) {
		if (!hover || !isMouse(event)) return;
		clearTimeout(leaving);
		open = true;
	}
	function leave(event: PointerEvent) {
		if (!hover || !isMouse(event)) return;
		clearTimeout(leaving);
		leaving = setTimeout(() => (open = false), 250);
	}
	function press(event: MouseEvent) {
		// The mouse has just opened it: a press does not close it again.
		open = hover && isMouse(event) ? true : !open;
	}

	/** What was pressed in it is done. */
	export function close() {
		open = false;
	}

	function closeOutside(event: Event) {
		if (event.target instanceof Node && !whole?.contains(event.target)) open = false;
	}
</script>

<svelte:window onpointerdown={closeOutside} onfocusin={closeOutside} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={whole}
	class="whole"
	class:sheet
	class:left={side === 'left'}
	onkeydown={closeOnEscape}
	onpointerenter={enter}
	onpointerleave={leave}
>
	<button
		bind:this={button}
		type="button"
		class:square={label}
		aria-expanded={open}
		aria-controls={id}
		aria-label={label}
		title={label}
		onclick={press}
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

	.left .panel {
		right: auto;
		left: 0;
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
