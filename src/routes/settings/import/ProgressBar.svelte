<script lang="ts">
	// How far something is, and what it is doing in plain words.
	interface Props {
		label: string;
		/** From 0 to 1. */
		part: number;
		text: string;
	}
	let { label, part, text }: Props = $props();
	const percent = $derived(Math.floor(part * 100));
</script>

<div class="progress">
	<p>{text}</p>
	<div
		class="track"
		role="progressbar"
		aria-label={label}
		aria-valuemin="0"
		aria-valuemax="100"
		aria-valuenow={percent}
		aria-valuetext={text}
	>
		<span style:width="{part * 100}%"></span>
	</div>
</div>

<style>
	p {
		margin-bottom: 8px;
		font-variant-numeric: tabular-nums;
	}

	.track {
		height: 8px;
		border-radius: 4px;
		background: var(--surface-2);
		overflow: hidden;
	}

	.track > span {
		display: block;
		height: 100%;
		border-radius: 0 4px 4px 0;
		background: var(--violet);
	}

	@media (forced-colors: active) {
		.track {
			border: 1px solid CanvasText;
		}

		.track > span {
			background: Highlight;
			forced-color-adjust: none;
		}
	}
</style>
