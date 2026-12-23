<script lang="ts">
	import { backFromLinking } from '#lib/address.ts';
	import type { IssueLine } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { can, type Holder } from '#lib/roles.ts';

	// What is not as it should be with an issue: GitHub did not answer, or has nobody's name on it.
	interface Props {
		issue: IssueLine;
		who: Holder;
		/** The person who reads this holds what it is about. */
		mine: boolean;
	}
	let { issue, who, mine }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.teamHalf.issue);
</script>

{#if issue.is === 'waiting' || issue.is === 'refused'}
	<p>{t[issue.is]}</p>
{/if}
{#if issue.unlinked && mine}
	<p><a class="text-link" href={backFromLinking()}>{t.linkYours}</a></p>
{:else if issue.unlinked && can(who, 'assign')}
	<p>{t.nobody(issue.unlinked)}</p>
{/if}

<style>
	p {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}
</style>
