<script lang="ts">
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconLock from '@tabler/icons-svelte/icons/lock';
	import IconEdit from '@tabler/icons-svelte/icons/pencil';
	import { page } from '$app/state';
	import { editTestAddress, testsAddress } from '#lib/address.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import Pictures from '#lib/components/Pictures.svelte';
	import VerdictLabel from '#lib/components/VerdictLabel.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { tellRead } from '#lib/read.ts';
	import { seesAllTests, type AnswerRefused, type TestDid } from '#lib/tests.ts';
	import type { PageProps } from './$types';
	import TestSide from './TestSide.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests);
	const test = $derived(data.test);
	/** Their answer is about steps that are not there any more. */
	const old = $derived(test.mayAnswer && test.answers.some((one) => one.mine && one.earlier));

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	let latest = $state<{ on: number; done: TestDid | undefined }>();
	const done = $derived.by(() => {
		if (latest?.on === test.id) return latest.done;
		if (form?.done) return form.done;
		return page.url.searchParams.get('saved') === 'yes' ? 'saved' : undefined;
	});

	const say = (what: TestDid | undefined) => (latest = { on: test.id, done: what });
	const refused = $derived(form?.why ? (form as AnswerRefused) : undefined);

	// Its news is read once the page is there: pointing at a link already asks for the page.
	let told = '';
	$effect(() => {
		const { now } = data;
		const { id } = test;
		const news = data.bell?.rows.some((row) => row.kind === 'test' && row.id === id && row.unread);
		const once = `${String(id)} ${now.toISOString()}`;
		if (!news || told === once) return;
		told = once;
		void tellRead({ test: id, at: now });
	});

	/** Whose account is deleted has no name any more. */
	const named = (username: string | null) => username ?? i18n.t.comments.deleted;
</script>

<svelte:head>
	<title>{test.title} · {i18n.t.siteName}</title>
</svelte:head>

<a class="text-link back" href={testsAddress()}>
	<IconBack size={20} aria-hidden="true" />
	{data.person && seesAllTests(data.person) ? i18n.t.teamPages.tests : t.tab}
</a>

<article class="card">
	<div class="text">
		<div class="head">
			<h1>{test.title}</h1>
			{#if data.mayChange && !test.closed}
				<a class="edit" href={editTestAddress(test.id)} aria-label={t.edit} title={t.edit}>
					<IconEdit size={20} aria-hidden="true" />
				</a>
			{/if}
		</div>
		<MetaLine>
			<span>{t.wrote(named(test.author))}</span>
			<time datetime={test.createdAt.toISOString()}>{i18n.t.ago(test.createdAt, data.now)}</time>
		</MetaLine>
		{#if test.closed}
			<p class="note">
				<IconLock size={20} aria-hidden="true" />
				<span>
					{t.closedBy(named(test.closed.by))}
					<time datetime={test.closed.at.toISOString()}>
						{i18n.t.ago(test.closed.at, data.now)}
					</time>
				</span>
			</p>
		{:else if old}
			<p class="note">{t.again}</p>
		{/if}
		<h2 class="read-out">{t.steps}</h2>
		<ol class="steps">
			{#each test.steps as { text, expect }, place (place)}
				<li>
					<p>{text}</p>
					{#if expect}<p class="expect"><strong>{t.expect}</strong> {expect}</p>{/if}
				</li>
			{/each}
		</ol>
	</div>
	{#key test.id}
		<TestSide
			{test}
			pull={data.pull}
			mayChange={data.mayChange}
			now={data.now}
			again={page.url.searchParams.get('answer') === 'yes'}
			{done}
			refused={latest ? undefined : refused}
			stale={!latest && !!form?.stale}
			ondone={say}
		/>
	{/key}
</article>

<section class="under" aria-labelledby="answers">
	<h2 id="answers">{t.answers}</h2>
	{#if test.answers.length === 0}
		<p class="none">{t.nobody}</p>
	{:else}
		<ol>
			{#each test.answers as answer (answer.id)}
				<li>
					<Photo username={answer.by} photo={answer.photo} mine={answer.mine} />
					<div class="answer">
						<p class="by">
							<strong>{named(answer.by)}</strong>
							<VerdictLabel verdict={answer.verdict} />
							<span class="when">
								<time datetime={answer.at.toISOString()}>{i18n.t.ago(answer.at, data.now)}</time>
								{#if answer.earlier}· {t.earlier}{/if}
							</span>
						</p>
						{#if answer.written.length > 0}<WrittenText text={answer.written} />{/if}
						<Pictures pictures={answer.pictures} small />
					</div>
				</li>
			{/each}
		</ol>
	{/if}
</section>

<style>
	.back {
		margin-left: -2px;
	}

	/* A decision card, like the one of a task: what to try on the left, how it went on the right. */
	.card {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 320px;
		gap: 40px;
		margin-top: 16px;
		padding: 32px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.text {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 16px;
	}

	h1 {
		min-width: 0;
		font-size: 28px;
		line-height: 36px;
		overflow-wrap: anywhere;
	}

	.edit {
		flex: none;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		margin: -4px -8px -4px 0;
		border-radius: var(--radius);
		color: var(--text-2);
	}

	.edit:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.text > :global(div:nth-child(2)) {
		margin-top: -12px;
	}

	.note {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--amber);
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.note:has(:global(svg)) {
		color: var(--text-2);
	}

	.note > :global(svg) {
		margin-top: 2px;
	}

	.steps {
		display: grid;
		gap: 20px;
		margin-top: 8px;
		counter-reset: step;
	}

	.steps li {
		position: relative;
		max-width: 720px;
		padding-left: 44px;
		overflow-wrap: anywhere;
		counter-increment: step;
	}

	.steps li::before {
		content: counter(step);
		position: absolute;
		left: 0;
		top: -1px;
		width: 28px;
		height: 28px;
		border-radius: var(--radius);
		background: var(--violet-soft);
		color: var(--violet-text);
		font-size: 15px;
		line-height: 28px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}

	.steps p {
		white-space: pre-line;
	}

	.expect {
		margin-top: 4px;
		color: var(--text-2);
	}

	.expect strong {
		font-weight: 600;
	}

	/* As wide as the steps it is about. */
	.under {
		max-width: 1120px;
		margin-top: 48px;
		padding-inline: 32px;
	}

	.under ol {
		margin-top: 4px;
	}

	.under li {
		display: flex;
		gap: 16px;
		padding-block: 20px;
	}

	.under li + li {
		border-top: 1px solid var(--divider);
	}

	.answer {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.by {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		font-size: 15px;
		line-height: 22px;
	}

	.by strong {
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.when {
		color: var(--text-3);
		font-size: 14px;
	}

	.none {
		margin-top: 8px;
		color: var(--text-3);
	}

	@media (max-width: 1000px) {
		.card {
			grid-template-columns: minmax(0, 1fr);
			gap: 28px;
		}
	}

	@media (max-width: 700px) {
		.card {
			margin-inline: -8px;
			padding: 24px 16px;
		}

		.under {
			padding-inline: 0;
		}
	}
</style>
