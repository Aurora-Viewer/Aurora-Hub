<script lang="ts">
	// What someone wrote, always as text: a blank line starts a paragraph.
	let { text }: { text: string } = $props();
	const paragraphs = $derived(text.split(/\n{2,}/));
</script>

<div>
	{#each paragraphs as paragraph, index (index)}
		<p>{paragraph}</p>
	{/each}
</div>

<style>
	div {
		max-width: 720px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
</style>
