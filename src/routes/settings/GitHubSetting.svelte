<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { settingsAddress } from '#lib/address.ts';
	import Asking from '#lib/components/Asking.svelte';
	import Online from '#lib/components/Online.svelte';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import type { GitHubCame, GitHubState } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// The project of the team on GitHub: connected in two presses, there and back.
	interface Props {
		github: GitHubState;
		now: Date;
		/** What the last press did, there or here. */
		came: GitHubCame | undefined;
		/** "Disconnect" was pressed: it asks once. */
		asking: boolean;
		send: SubmitFunction;
		oncancel: () => void;
	}
	let { github, now, came, asking, send, oncancel }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.settings.github);
	const wrong = $derived(came === 'failed' || came === 'several' ? t[came] : undefined);
</script>

<SettingRow id="github" title={t.title} hint={t.hint}>
	{#snippet control()}
		{#if github.is === 'none'}
			<!-- It goes to GitHub, which asks for a name and comes back. -->
			<form method={github.form.method} action={github.form.action}>
				{#each Object.entries(github.form.fields) as [name, value] (name)}
					<input type="hidden" {name} {value} />
				{/each}
				<button class="button quiet">{t.connect}</button>
			</form>
		{:else if github.is === 'no-project'}
			<a class="button quiet" href={github.choose} rel="external">{t.choose}</a>
		{:else if github.is === 'connected' && !asking}
			<form method="POST" action="?/disconnect" use:enhance={send}>
				<!-- "Disconnect GitHub", read out: there is another one on the page. -->
				<button
					class="button quiet"
					id="ask-disconnect"
					aria-labelledby="ask-disconnect github-title"
				>
					{t.disconnect}
				</button>
			</form>
		{/if}
	{/snippet}
	{#if github.is === 'connected'}
		<Online
			here={github.answers}
			text={github.answers ? t.connected(github.project) : t.silent}
			last={github.answers || !github.last
				? undefined
				: i18n.t.settings.object.last(i18n.t.ago(github.last, now))}
		/>
		{#if asking}
			<Asking
				question={t.ask}
				yes={t.yes}
				action="?/disconnect"
				{send}
				cancel={settingsAddress('general')}
				{oncancel}
			>
				<input type="hidden" name="sure" value="yes" />
			</Asking>
		{/if}
	{:else if github.is === 'unreachable'}
		<Online here={false} text={t.unreachable} />
	{:else if github.is === 'no-project' && !wrong}
		<Online here={false} text={t.noProject} />
	{/if}
	<div class="result" role="status">
		{#if came === 'disconnected'}
			<p><IconDone size={20} aria-hidden="true" />{t.gone}</p>
		{/if}
	</div>
	{#if wrong}
		<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</SettingRow>
