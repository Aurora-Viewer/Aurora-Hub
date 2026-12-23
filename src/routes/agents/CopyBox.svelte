<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';

	// Something to paste elsewhere, whole. A press on the button copies it; without that, a press on the
	// text selects all of it.
	let { label, text }: { label: string; text: string } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.agents);

	let box = $state<HTMLElement>();
	let copied = $state(false);

	async function copy() {
		if (box) getSelection()?.selectAllChildren(box);
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
		} catch {
			// It is selected: Ctrl+C does it.
		}
	}
</script>

<div class="whole">
	<div class="head">
		<p>{label}</p>
		<button type="button" class="text-link" aria-label="{t.copy}: {label}" onclick={copy}>
			<span role="status">{copied ? t.copied : t.copy}</span>
		</button>
	</div>
	<code bind:this={box}>{text}</code>
</div>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 4px;
	}

	p {
		font-weight: 600;
	}

	code {
		display: block;
		padding: 12px 14px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		color: var(--text-2);
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
		font-size: 15px;
		line-height: 24px;
		overflow-wrap: anywhere;
		user-select: all;
	}
</style>
