<script lang="ts">
	import { tick } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { agentsAddress, profileAddress } from '#lib/address.ts';
	import {
		AGENT_KINDS,
		LONGEST_TOKEN_NAME,
		TOKEN_LASTS,
		USUAL_LASTS,
		type AgentKind,
		type TokenAnswer
	} from '#lib/agents.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import CopyBox from './CopyBox.svelte';

	// How a member lets their AI agents in. A token is shown once, in the place of what made it.
	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.agents);

	// What the last button did. Without JavaScript, it comes with the page.
	let latest = $state<{ answer: TokenAnswer | undefined }>();
	const answer = $derived<TokenAnswer | undefined>(latest ? latest.answer : (form ?? undefined));
	const made = $derived(answer && 'did' in answer && answer.did === 'made' ? answer : undefined);
	const why = $derived(answer && 'why' in answer ? answer.why : undefined);

	let name = $state('');
	let kind = $state<AgentKind>('claude');
	const bearer = $derived(`Authorization: Bearer ${made?.token ?? ''}`);

	let title = $state<HTMLElement>();
	let sending = false;
	/** Sends a form where the person is, brings the page up to date, then moves the focus. */
	const send =
		(then: () => HTMLElement | null | undefined): SubmitFunction =>
		({ cancel }) => {
			if (sending) return cancel();
			sending = true;
			return async ({ result, update }) => {
				sending = false;
				if (result.type === 'redirect') return update();
				latest = {
					answer:
						result.type === 'error' ? { why: 'failed' } : (result.data as TokenAnswer | undefined)
				};
				if (result.type === 'success') await refreshAll();
				await tick();
				then()?.focus();
			};
		};
	const find = (id: string) => document.getElementById(id);

	async function again() {
		latest = { answer: undefined };
		name = '';
		await tick();
		find('name')?.focus();
	}
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

<a class="text-link back" href={profileAddress('settings')}>
	<IconBack size={20} aria-hidden="true" />{i18n.t.profile.settings}
</a>
<h1>{t.title}</h1>
<p class="intro">{t.intro}</p>

{#snippet wrong(id: string, text: string)}
	<p {id} class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{text}</p>
{/snippet}

<div class="columns">
	<section class="card" aria-labelledby="add-title">
		{#if made}
			<h2 id="add-title" bind:this={title} tabindex="-1">
				<IconDone size={24} aria-hidden="true" />{t.made(made.name)}
			</h2>
			<p class="once">{t.once}</p>
			<fieldset>
				<legend>{t.how}</legend>
				{#each AGENT_KINDS as one (one)}
					<label class="chip">
						<input class="read-out {one}" type="radio" name="kind" value={one} bind:group={kind} />
						{t.kinds[one]}
					</label>
				{/each}
			</fieldset>
			<!-- One of the three shows, by the styles alone. -->
			<div class="how for-claude">
				<CopyBox
					label={t.claude}
					text={`claude mcp add --transport http aurora-hub ${data.site}/mcp --header "${bearer}"`}
				/>
			</div>
			<div class="how for-other">
				<CopyBox label={t.address} text="{data.site}/mcp" />
				<CopyBox label={t.header} text="Bearer {made.token}" />
			</div>
			<div class="how for-script">
				<CopyBox
					label={t.script}
					text={`curl -H "${bearer}" "${data.site}/api/v1/posts?text=inventory"`}
				/>
			</div>
			<a class="text-link another" href={agentsAddress()} onclick={again}>{t.another}</a>
		{:else}
			<h2 id="add-title">{t.add}</h2>
			<form
				method="POST"
				action="?/make"
				use:enhance={send(() => (made ? title : find('name')))}
				oninput={() => (latest = { answer: undefined })}
			>
				<div class="field">
					<label for="name">{t.name}</label>
					<input
						class="words"
						id="name"
						name="name"
						autocomplete="off"
						maxlength={LONGEST_TOKEN_NAME}
						placeholder={t.nameExample}
						bind:value={name}
						aria-invalid={why === 'name'}
						aria-describedby={why === 'name' ? 'name-wrong' : 'name-hint'}
					/>
					{#if why === 'name'}
						{@render wrong('name-wrong', t.wrong.name)}
					{:else}
						<p id="name-hint">{data.mayWrite ? t.nameHint : t.nameHintReads}</p>
					{/if}
				</div>
				<fieldset>
					<legend>{t.lasts}</legend>
					{#each TOKEN_LASTS as days (days)}
						<label class="chip">
							<input
								class="read-out"
								type="radio"
								name="days"
								value={days}
								checked={days === USUAL_LASTS}
							/>
							{t.days(days)}
						</label>
					{/each}
				</fieldset>
				{#if data.mayWrite}
					<fieldset>
						<legend>{t.access}</legend>
						<label class="chip">
							<input class="read-out" type="radio" name="access" value="read" checked />
							{t.reads}
						</label>
						<label class="chip">
							<input class="read-out" type="radio" name="access" value="write" />
							{t.writes}
						</label>
					</fieldset>
				{:else}
					<p>{t.readsOnly}</p>
				{/if}
				<div class="send">
					<button class="button">{t.make}</button>
					{#if why === 'many' || why === 'failed'}
						{@render wrong('make-wrong', t.wrong[why])}
					{/if}
				</div>
			</form>
		{/if}
	</section>

	<div class="side">
		<section aria-labelledby="mine-title">
			<h2 id="mine-title" tabindex="-1">{t.mine}</h2>
			<div class="result" role="status">
				{#if answer && 'did' in answer && answer.did !== 'made'}
					<p>
						<IconDone size={20} aria-hidden="true" />
						{answer.did === 'stopped' ? t.stopped(answer.name) : t.back(answer.name)}
					</p>
					{#if answer.did === 'stopped'}
						<form method="POST" action="?/back" use:enhance={send(() => find('mine-title'))}>
							<input type="hidden" name="id" value={answer.id} />
							<button class="text-link" id="undo">{t.undo}</button>
						</form>
					{/if}
				{/if}
			</div>
			{#if why === 'late'}{@render wrong('back-wrong', t.wrong.late)}{/if}
			{#if data.tokens.length > 0}
				<ul>
					{#each data.tokens as one (one.id)}
						<li>
							<div class="text">
								<h3 id="token-{one.id}">{one.name}</h3>
								<MetaLine>
									<span>{one.writes ? t.writes : t.reads}</span>
									<span>{t.until(i18n.t.day(one.endsAt, data.now))}</span>
									<span>
										{one.lastUsedAt ? t.used(i18n.t.ago(one.lastUsedAt, data.now)) : t.neverUsed}
									</span>
								</MetaLine>
							</div>
							<form method="POST" action="?/stop" use:enhance={send(() => find('undo'))}>
								<input type="hidden" name="id" value={one.id} />
								<button class="text-link" aria-describedby="token-{one.id}">{t.stop}</button>
							</form>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="none">{t.none}</p>
			{/if}
		</section>

		<section aria-labelledby="know-title">
			<h2 id="know-title">{t.know}</h2>
			<ul class="facts">
				{#each t.facts as fact (fact)}<li>{fact}</li>{/each}
			</ul>
			<a class="text-link" href={agentsAddress('tools')}>{t.toTools}</a>
		</section>
	</div>
</div>

<style>
	.back {
		margin-top: -16px;
	}

	.intro {
		max-width: 720px;
		margin-top: 8px;
		color: var(--text-2);
	}

	.columns {
		display: flex;
		flex-direction: column;
		gap: 48px;
		margin-top: 32px;
	}

	.card {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 24px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.card h2 {
		display: flex;
		align-items: center;
		gap: 10px;
		overflow-wrap: anywhere;
	}

	.card h2 :global(svg) {
		color: var(--success);
	}

	h2:focus-visible {
		outline: none;
	}

	.once {
		margin-top: -12px;
		color: var(--text-2);
	}

	.card form,
	.how {
		display: flex;
		flex-direction: column;
		gap: 24px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.field label,
	legend {
		font-weight: 600;
	}

	form p:not(.wrong) {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	fieldset {
		min-width: 0;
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
	}

	.chip {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: 48px;
		padding-inline: 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
	}

	.chip:hover {
		border-color: var(--border-hover);
		color: var(--text);
	}

	.chip:has(:checked) {
		border-color: var(--violet);
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.chip:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.how {
		display: none;
	}

	.card:has(.claude:checked) .for-claude,
	.card:has(.other:checked) .for-other,
	.card:has(.script:checked) .for-script {
		display: flex;
	}

	.send {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 20px;
	}

	.another {
		align-self: flex-start;
	}

	.side {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 40px;
	}

	.side li {
		display: flex;
		align-items: center;
		gap: 16px;
		padding-block: 14px;
	}

	.side li + li {
		border-top: 1px solid var(--divider);
	}

	.text {
		flex: 1;
		min-width: 0;
	}

	h3 {
		font-size: 17px;
		line-height: 26px;
		overflow-wrap: anywhere;
	}

	.none {
		margin-top: 8px;
		color: var(--text-3);
	}

	.facts {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-block: 12px 8px;
		color: var(--text-2);
	}

	.facts li,
	.facts li + li {
		padding: 0;
		border: 0;
	}

	@media (min-width: 1000px) {
		.columns {
			display: grid;
			grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
			gap: 64px;
			align-items: start;
		}
	}
</style>
