<script lang="ts">
	// Whether what the hub leans on is there: a dot, and a word.
	interface Props {
		here: boolean;
		text: string;
		/** When it was last heard, once it is silent. */
		last?: string | undefined;
	}
	let { here, text, last }: Props = $props();
</script>

<p class:here>
	<span class="dot" aria-hidden="true"></span>
	{text}
	{#if last}<span class="last">{last}</span>{/if}
</p>

<style>
	p {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 10px;
		color: var(--text);
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.dot {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--danger);
	}

	.here .dot {
		background: var(--success);
	}

	.last {
		color: var(--text-3);
		font-weight: 400;
	}
</style>
