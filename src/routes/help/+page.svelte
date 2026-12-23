<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { ResolvedPathname } from '$app/types';
	import { contactAddress, profileAddress } from '#lib/address.ts';
	import { STATUSES } from '#lib/board.ts';
	import Fold from '#lib/components/Fold.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Messages } from '#lib/i18n/en.ts';

	const i18n = getI18n();
	const t = $derived(i18n.t.help);

	type Answer = keyof Messages['help']['answers'];
	const GROUPS: [keyof Messages['help']['groups'], Answer[]][] = [
		['signIn', ['sign-in', 'no-code', 'not-asked']],
		['posting', ['kind', 'same', 'language', 'waiting', 'mistake', 'adult']],
		['after', ['words', 'dates', 'news', 'decide', 'report', 'blocked']],
		['account', ['known', 'leave']]
	];
	/** Where one can do what the answer says. */
	const places = $derived<Partial<Record<Answer, { to: ResolvedPathname; text: string }>>>({
		news: { to: profileAddress('settings'), text: i18n.t.privacy.choices.toSettings },
		known: { to: resolve('/privacy'), text: i18n.t.privacy.title },
		leave: { to: profileAddress('settings'), text: i18n.t.privacy.choices.toSettings }
	});
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

<h1>{t.title}</h1>
<p class="intro">
	{t.intro}
	{#if !page.data.noRequests}<a href={contactAddress()}>{t.ask}</a>{/if}
</p>

<div class="groups">
	{#each GROUPS as [group, answers] (group)}
		<section aria-labelledby="{group}-title">
			<h2 id="{group}-title">{t.groups[group]}</h2>
			<ul>
				{#each answers as id (id)}
					{@const { title: question, text } = t.answers[id]}
					{@const place = places[id]}
					<li>
						<Fold {id} name="answer">
							{#snippet title()}{question}{/snippet}
							{#each text as one (one)}<p>{one}</p>{/each}
							{#if id === 'words'}
								<dl>
									{#each STATUSES as status (status)}
										<div>
											<dt>
												<StatusLabel post={{ kind: 'problem', status, releasedIn: null }} />
											</dt>
											<dd>{t.words[status]}</dd>
										</div>
									{/each}
								</dl>
							{/if}
							{#if place}<a class="text-link" href={place.to}>{place.text}</a>{/if}
						</Fold>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.intro {
		margin-top: 8px;
		color: var(--text-2);
	}

	.groups {
		display: flex;
		flex-direction: column;
		gap: 40px;
		margin-top: 40px;
	}

	ul {
		margin-top: 8px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.text-link {
		align-self: flex-start;
	}

	dl {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin: 0;
	}

	dd {
		margin: 0;
	}

	/* Two columns that fill by themselves: an answer that opens moves only what is under it. */
	@media (min-width: 1000px) {
		.groups {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 48px 64px;
			align-items: start;
		}
	}
</style>
