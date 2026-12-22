<script lang="ts">
	import { resolve } from '$app/paths';
	import IconUp from '@tabler/icons-svelte/icons/chevron-up';
	import type { Kind } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// "Me too" and "I want this". For now everyone is a visitor: the box leads to Sign in.
	let { kind, votes, describedby }: { kind: Kind; votes: number; describedby: string } = $props();
	const i18n = getI18n();
	const label = $derived(i18n.t.post.voteToSignIn[kind](votes));
</script>

<a
	href={resolve('/[page=soon]', { page: 'sign-in' })}
	aria-label={label}
	aria-describedby={describedby}
>
	<IconUp size={20} stroke={2.4} aria-hidden="true" />
	<span>{votes}</span>
</a>

<style>
	a {
		position: relative;
		flex: none;
		width: 56px;
		height: 64px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text);
	}

	a:hover {
		border-color: var(--border-hover);
		background: var(--surface-2-hover);
		text-decoration: none;
	}

	span {
		line-height: 22px;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}
</style>
