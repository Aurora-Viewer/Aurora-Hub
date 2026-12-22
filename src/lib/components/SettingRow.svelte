<script lang="ts">
	import type { Snippet } from 'svelte';

	// One setting: what it is on the left, what changes it on the right.
	interface Props {
		id: string;
		title: string;
		hint: string;
		control: Snippet;
		/** What the last press did, or a second question. */
		children?: Snippet;
	}
	let { id, title, hint, control, children }: Props = $props();
</script>

<div class="row">
	<div class="text">
		<h3 id="{id}-title">{title}</h3>
		<p id="{id}-hint">{hint}</p>
	</div>
	<div class="control">{@render control()}</div>
	{@render children?.()}
</div>

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 20px;
		padding-block: 16px;
	}

	.row + :global(.row) {
		border-top: 1px solid var(--divider);
	}

	.text {
		/* On a phone, two buttons go under it. */
		flex: 1 1 240px;
		min-width: 0;
	}

	h3 {
		font-size: 17px;
		line-height: 26px;
	}

	.text p {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.control {
		flex: none;
		max-width: 100%;
		display: flex;
		align-items: center;
		gap: 4px 12px;
	}

	.control > :global(.button),
	.control :global(form .button) {
		min-height: 48px;
		padding-inline: 16px;
		font-size: 16px;
	}

	/* What comes under it takes the whole width. */
	.row > :global(:nth-child(n + 3)) {
		flex-basis: 100%;
	}
</style>
