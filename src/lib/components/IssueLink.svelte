<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconUnlink from '@tabler/icons-svelte/icons/unlink';
	import type { IssueLine } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { can, type Holder } from '#lib/roles.ts';

	// The number of an issue, that opens it on GitHub, and what unties it. Nothing until GitHub gave it one.
	interface Props {
		issue: IssueLine;
		who: Holder;
		/** The number alone: "GitHub" is written beside it. */
		short?: boolean;
		send: SubmitFunction;
	}
	let { issue, who, short = false, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.teamHalf);
</script>

{#if issue.number && issue.address}
	<div class="issue">
		<a href={issue.address} target="_blank" rel="external noopener">
			{#if short}
				#{issue.number}
			{:else}
				<IconGitHub size={18} aria-hidden="true" />{t.issue.number(issue.number)}
			{/if}
		</a>
		{#if issue.is === 'closed'}<span>{t.issue.closed}</span>{/if}
		{#if !issue.made && can(who, 'link-github')}
			<form method="POST" action="?/unlink" use:enhance={send}>
				<button aria-label={t.link.unlink} title={t.link.unlink}>
					<IconUnlink size={18} aria-hidden="true" />
				</button>
			</form>
		{/if}
	</div>
{/if}

<style>
	.issue,
	a {
		display: flex;
		align-items: center;
	}

	.issue {
		gap: 0 8px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	a {
		gap: 6px;
		font-weight: 600;
	}

	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		margin-block: -5px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	button:hover {
		background: var(--surface-2);
		color: var(--text);
	}
</style>
