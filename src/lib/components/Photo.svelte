<script lang="ts">
	import IconUser from '@tabler/icons-svelte/icons/user';

	// Whose name is beside it: a screen reader has nothing to say here.
	interface Props {
		/** Nothing once the account is deleted. */
		username: string | null;
		mine?: boolean;
	}
	let { username, mine = false }: Props = $props();
</script>

<span class:mine aria-hidden="true">
	{#if username}
		{username.charAt(0).toUpperCase()}
	{:else}
		<IconUser size={20} />
	{/if}
</span>

<style>
	span {
		flex: none;
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--violet-text);
		font-size: 16px;
		font-weight: 700;
	}

	.mine {
		background: var(--primary);
		color: var(--on-primary);
	}
</style>
