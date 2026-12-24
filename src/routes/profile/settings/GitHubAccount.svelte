<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import { gitHubProfile, type MyGitHub } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { SettingsAnswer } from '#lib/profile.ts';

	// Their account on GitHub: linked by going there and back.
	interface Props {
		github: MyGitHub;
		answer: SettingsAnswer | undefined;
		/** What a form of the settings does once it is sent. */
		send: (then?: () => void) => SubmitFunction;
	}
	let { github, answer, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.profile.github);

	const said = $derived.by(() => {
		if (answer) return 'did' in answer && answer.did === 'unlinked' ? t.unlinked : undefined;
		return github.came === 'linked' && github.login ? t.linked : undefined;
	});
	const wrong = $derived(
		!answer && (github.came === 'taken' || github.came === 'failed') ? t[github.came] : undefined
	);
	const hint = $derived(
		[t.hint, github.holds && t.holds, github.reviews && t.reviews, !github.login && t.written]
			.filter(Boolean)
			.join(' ')
	);
	/** The button that was pressed is gone. */
	const back = () => document.getElementById('link-github')?.focus();
</script>

<SettingRow id="github" title={t.title} {hint}>
	{#snippet control()}
		{#if github.login}
			<a
				class="text-link"
				href={gitHubProfile(github.login)}
				target="_blank"
				rel="external noopener"
			>
				{github.login}
			</a>
			<form method="POST" action="?/unlink" use:enhance={send(back)}>
				<button class="button quiet" aria-describedby="github-title">{t.unlink}</button>
			</form>
		{:else}
			<!-- It leaves the hub: the browser follows it. -->
			<form method="POST" action={resolve('/profile/github')}>
				<button class="button quiet" id="link-github" aria-describedby="github-title github-hint">
					{t.link}
				</button>
			</form>
		{/if}
	{/snippet}
	<div class="result" role="status">
		{#if said}<p><IconDone size={20} aria-hidden="true" />{said}</p>{/if}
	</div>
	{#if wrong}
		<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</SettingRow>

<style>
	a {
		overflow-wrap: anywhere;
	}
</style>
