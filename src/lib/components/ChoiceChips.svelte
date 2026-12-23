<script lang="ts">
	// One of a few short answers, as buttons side by side.
	interface Props {
		name: string;
		legend: string;
		/** For what is named by its question. */
		id?: string;
		choices: readonly { value: string; label: string }[];
		value: string;
		describedby?: string;
		onchoose?: () => void;
	}
	let { name, legend, id, choices, value = $bindable(), describedby, onchoose }: Props = $props();
</script>

<fieldset aria-describedby={describedby}>
	<legend {id}>{legend}</legend>
	{#each choices as choice (choice.value)}
		<label>
			<input
				class="read-out"
				type="radio"
				{name}
				value={choice.value}
				bind:group={value}
				onchange={() => onchoose?.()}
			/>
			{choice.label}
		</label>
	{/each}
</fieldset>

<style>
	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 8px;
		padding: 0;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	label {
		position: relative;
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 8px 14px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
		cursor: pointer;
	}

	label:hover {
		border-color: var(--border-hover);
		background: var(--surface-2-hover);
	}

	label:has(:checked) {
		border-color: var(--violet);
		background: var(--violet-soft);
	}

	label:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
</style>
