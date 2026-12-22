<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import SettingRow from './SettingRow.svelte';

	// A setting that is on or off. The form says what the person wants, for who has no JavaScript.
	interface Props {
		id: string;
		title: string;
		hint: string;
		on: boolean;
		/** Something else has to be on first: the hint says what. */
		locked?: boolean;
		action: string;
		send: SubmitFunction;
	}
	let { id, title, hint, on, locked = false, action, send }: Props = $props();
</script>

<SettingRow {id} {title} {hint}>
	{#snippet control()}
		<form method="POST" {action} use:enhance={send}>
			<input type="hidden" name="wanted" value={on ? 'no' : 'yes'} />
			<button
				class="switch"
				role="switch"
				disabled={locked}
				aria-checked={on}
				aria-labelledby="{id}-title"
				aria-describedby="{id}-hint"
			>
				<span></span>
			</button>
		</form>
	{/snippet}
</SettingRow>

<style>
	.switch {
		width: 52px;
		height: 44px;
		display: grid;
		align-items: center;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
	}

	.switch span {
		position: relative;
		height: 30px;
		border: 1px solid var(--border-hover);
		border-radius: var(--radius);
		background: var(--field);
		transition: background-color 0.12s;
	}

	.switch span::after {
		content: '';
		position: absolute;
		top: 4px;
		left: 4px;
		width: 20px;
		height: 20px;
		border-radius: 4px;
		background: var(--text-2);
		transition: transform 0.12s;
	}

	.switch:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.switch:hover:enabled span {
		background: var(--surface-2);
	}

	.switch[aria-checked='true'] span {
		border-color: var(--primary);
		background: var(--primary);
	}

	.switch[aria-checked='true'] span::after {
		background: var(--on-primary);
		transform: translateX(22px);
	}
</style>
