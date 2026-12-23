<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import { blogPostAddress, type BlogPlace } from '#lib/address.ts';
	import {
		BLOG_KINDS,
		LONGEST_SLUG,
		LONGEST_SUMMARY,
		slugFor,
		slugOf,
		type BlogAuthor,
		type BlogPage,
		type BlogSettings
	} from '#lib/blog.ts';
	import type { PictureRow } from '#lib/board.ts';
	import { plusDays } from '#lib/days.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Locale } from '#lib/i18n/index.ts';
	import type { ArticleBlock } from '#lib/writing/written.ts';
	import BlogPreview from './BlogPreview.svelte';
	import Conflict from './Conflict.svelte';
	import CoverField from './CoverField.svelte';
	import PostBar from './PostBar.svelte';
	import { Saver, type Answer } from './saver.svelte.ts';
	import TagsField from './TagsField.svelte';
	import WhenCard from './WhenCard.svelte';

	// The second step: what goes with the text, saved as it changes, then now or later.
	interface Came extends Answer {
		/** The number of the cover, once it is saved. */
		cover?: string;
		did?: 'published' | 'scheduled';
		/** Someone else changed it: what it is now. */
		latest?: string | undefined;
		/** What came without JavaScript. */
		typed?: BlogSettings;
		when?: { later: boolean; day: string; time: string };
	}
	interface Props {
		post: BlogPage;
		publish: {
			settings: BlogSettings & {
				ownSlug: boolean;
				slugStays: boolean;
				authorName: string | undefined;
				cover: PictureRow | undefined;
				version: string;
				slug: string;
			};
			authors: BlogAuthor[];
			preview:
				| {
						language: Locale;
						title: string;
						written: ArticleBlock[];
						around: Parameters<typeof BlogPreview>[1]['around'];
				  }
				| undefined;
			clock: { day: string; time: string };
			today: string;
			ask: BlogPlace['ask'];
		};
		came: Came | undefined;
		/** Starts this step again, with what someone else changed. */
		again: () => void;
	}
	let { post, publish, came, again }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
	const settings = $derived(publish.settings);

	const start = untrack(() => came?.typed ?? publish.settings);
	let kind = $state(start.kind);
	let tags = $state(start.tags);
	let author = $state(start.author ?? '');
	let free = $state(start.free);
	let coverSays = $state(start.coverSays);
	let coverId = $state(untrack(() => came?.cover ?? publish.settings.cover?.id ?? ''));
	let file = $state.raw<File>();
	let summaries = $state<Partial<Record<Locale, string>>>({ ...start.summaries });

	const isComing = $derived(post.state === 'scheduled');
	const when = untrack(() => {
		const { clock, today } = publish;
		if (came?.when) return came.when;
		return isComing
			? { later: true, ...clock }
			: { later: false, day: plusDays(today, 1), time: '18:00' };
	});
	let later = $state(when.later);
	let day = $state(when.day);
	let time = $state(when.time);

	// The address follows the day and the title until someone writes one.
	let ownSlug = $state(untrack(() => publish.settings.ownSlug));
	let typedSlug = $state<string>();
	const slug = $derived.by(() => {
		if (typedSlug !== undefined) return typedSlug;
		// The hub may have added a number to it.
		const kept = ownSlug || settings.slugStays || (isComing && day === publish.clock.day);
		return kept ? settings.slug : slugFor(later ? day : publish.today, post.title);
	});

	let form = $state<HTMLFormElement>();
	let sent: File | undefined;
	let latest = $state(untrack(() => came?.latest));
	let did = $state(untrack(() => came?.did));
	let busy = $state(false);
	let ask = $state(untrack(() => publish.ask));
	const saver = new Saver<Came>({
		version: untrack(() => came?.version ?? publish.settings.version),
		form: () => form,
		wait: () => 1000,
		fill: (data) => {
			sent = file;
			if (file) data.set('cover', file, file.name);
			// As long as nobody writes one, the hub makes it.
			data.set('slug', typedSlug ?? '');
			data.set('slug-was', typedSlug === undefined ? '' : ' ');
		},
		onsaved: async (answer) => {
			if (sent && sent === file) {
				coverId = answer.cover ?? '';
				file = undefined;
			}
			did = answer.did;
			if (did) await refreshAll();
		},
		onrefused: (answer) => {
			latest = answer.latest;
			// It would be refused again with everything that follows.
			if (answer.why === 'picture' || answer.why === 'too-many') file = undefined;
		},
		leave: () => t.leave
	});
	const why = $derived(saver.why ?? came?.why);

	/** The button of the third card. What is being saved goes first. */
	const submit: SubmitFunction = async (input) => {
		if (!input.submitter) return saver.submit(input);
		if (busy || !(await saver.flush())) {
			input.cancel();
			return;
		}
		// What was typed since the button was pressed goes too.
		const { formData, formElement, submitter } = input;
		for (const name of [...formData.keys()]) formData.delete(name);
		for (const [name, value] of new FormData(formElement, submitter)) formData.append(name, value);
		busy = true;
		const done = await saver.submit(input);
		return async (result) => {
			await done?.(result);
			busy = false;
		};
	};
	const touched = () => {
		saver.touched();
	};

	const authors = $derived([
		...publish.authors,
		// They cannot write the blog any more, and stay the author of this one.
		...(settings.author && !publish.authors.some(({ id }) => id === settings.author)
			? [{ id: settings.author, username: settings.authorName ?? '', me: false }]
			: [])
	]);

	const preview = $derived(publish.preview);
	const place = $derived<BlogPlace>({ step: 'publish' });
	let shown = $state<HTMLElement>();
	let opened = false;
	onMount(() => {
		opened = true;
	});
	$effect(() => {
		// It is under the cards: it comes into view when it is asked for.
		if (preview && opened) void tick().then(() => shown?.scrollIntoView({ block: 'start' }));
	});
</script>

<PostBar {post} step="publish" saving={saver.is} />

{#if saver.is === 'changed' || (came?.why === 'changed' && !saver.why)}
	<div class="conflict">
		<Conflict
			onmine={() => {
				saver.keepMine(latest ?? '');
			}}
			ontheirs={() => {
				saver.takeTheirs(latest ?? '');
				void refreshAll().then(again);
			}}
		/>
	</div>
{/if}
{#if why === 'gone'}
	<p class="wrong conflict" role="alert">
		<IconAlert size={20} aria-hidden="true" />{t.wrong.gone}
	</p>
{/if}

<div class="cards">
	<!-- A day that is over says it itself, and never keeps the rest from being saved. -->
	<form
		bind:this={form}
		id="settings"
		novalidate
		method="POST"
		enctype="multipart/form-data"
		action="?/settings&step=publish"
		oninput={touched}
		use:enhance={submit}
	>
		<input type="hidden" name="version" value={came?.latest ?? settings.version} />
		<section class="card" aria-labelledby="cover-title">
			<h2 id="cover-title">{t.cover.title}</h2>
			<CoverField
				bind:id={coverId}
				bind:file
				bind:says={coverSays}
				wrong={why === 'picture' || why === 'too-many' ? t.wrong[why] : undefined}
				onchange={touched}
			/>
			<div class="field">
				{#each post.versions as { language } (language)}
					<label for="summary-{language}">
						{post.versions.length > 1 ? t.summary.in(t.languages[language]) : t.summary.label}
					</label>
					<textarea
						id="summary-{language}"
						class="words"
						name="summary-{language}"
						lang={language}
						maxlength={LONGEST_SUMMARY}
						aria-describedby="summary-hint"
						bind:value={summaries[language]}></textarea>
				{/each}
				<p id="summary-hint" class="hint">{t.summary.hint}</p>
			</div>
			<noscript><button class="button quiet">{t.save}</button></noscript>
		</section>

		<section class="card" aria-labelledby="site-title">
			<h2 id="site-title">{t.site}</h2>
			<fieldset>
				<legend>{t.kind}</legend>
				{#each BLOG_KINDS as one (one)}
					<label class="chip">
						<input
							class="read-out"
							type="radio"
							name="kind"
							value={one}
							checked={kind === one}
							onchange={() => {
								// The news are free to share, as long as nobody said otherwise.
								if (free === (kind === 'news')) free = one === 'news';
								kind = one;
							}}
						/>{t.kinds[one]}
					</label>
				{/each}
			</fieldset>
			<TagsField bind:tags onchange={touched} />
			<div class="field">
				<label for="author">{t.author}</label>
				<span class="menu">
					<select id="author" name="author" autocomplete="off" bind:value={author}>
						{#each authors as { id, username, me } (id)}
							<option value={id}>{me ? t.me(username) : username}</option>
						{/each}
						<option value="">{t.team}</option>
					</select>
					<IconDown size={20} aria-hidden="true" />
				</span>
			</div>
			<div>
				<label class="check">
					<input
						type="checkbox"
						name="free"
						value="yes"
						aria-describedby="free-hint"
						bind:checked={free}
					/>{t.free}
				</label>
				<p id="free-hint" class="hint">{t.freeHint}</p>
			</div>
			<div class="address">
				<p class="label">{t.address.label}</p>
				<p class="slug">{slugOf(slug) || '…'}</p>
				{#if !settings.slugStays}
					<details open={why === 'slug'}>
						<summary>{t.address.change}<IconDown size={20} aria-hidden="true" /></summary>
						<div class="field">
							<label for="slug">{t.address.field}</label>
							<input
								id="slug"
								class="words"
								name="slug"
								type="text"
								autocomplete="off"
								autocapitalize="off"
								spellcheck="false"
								maxlength={LONGEST_SLUG}
								aria-describedby={why === 'slug' ? 'slug-wrong slug-hint' : 'slug-hint'}
								aria-invalid={why === 'slug' ? 'true' : undefined}
								bind:value={() => slug, (typed) => (typedSlug = typed)}
								onchange={() => {
									// Written badly, or emptied to have the usual one again.
									if (typedSlug) typedSlug = slugOf(typedSlug);
									ownSlug = !!typedSlug;
								}}
							/>
							<input type="hidden" name="slug-was" value={settings.slug} />
							{#if why === 'slug'}
								<p id="slug-wrong" class="wrong" role="alert">
									<IconAlert size={20} aria-hidden="true" />{t.wrong.slug}
								</p>
							{/if}
							<p id="slug-hint" class="hint">{t.address.hint} {t.address.again}</p>
						</div>
					</details>
				{/if}
			</div>
		</section>
	</form>

	<div class="third">
		<WhenCard
			{post}
			form="settings"
			bind:later
			bind:day
			bind:time
			bind:ask
			today={publish.today}
			planned={isComing ? publish.clock : undefined}
			{why}
			{did}
			{busy}
			send={saver.first}
		/>
		<a
			class="button quiet"
			href={blogPostAddress(
				post.id,
				preview ? place : { ...place, preview: post.versions[0]?.language }
			)}
			aria-expanded={!!preview}
			data-sveltekit-reset="false"
		>
			{preview ? t.preview.hide : t.preview.show}
		</a>
	</div>
</div>

{#if preview}
	<section bind:this={shown} class="preview" aria-labelledby="preview-title">
		<div class="preview-top">
			<h2 id="preview-title">{t.preview.title}</h2>
			{#if post.versions.length > 1}
				<nav aria-label={t.preview.languages}>
					{#each post.versions as { language } (language)}
						<a
							href={blogPostAddress(post.id, { ...place, preview: language })}
							aria-current={language === preview.language ? 'true' : undefined}
							data-sveltekit-reset="false"
							data-sveltekit-replacestate
						>
							{t.languages[language]}
						</a>
					{/each}
				</nav>
			{/if}
		</div>
		<BlogPreview
			{...preview}
			{kind}
			day={post.state === 'draft' ? (later ? day : publish.today) : publish.clock.day}
			author={authors.find(({ id }) => id === author)?.username}
			cover={coverId}
			{coverSays}
			{tags}
			{free}
		/>
	</section>
{/if}

<style>
	.conflict {
		margin-top: 24px;
	}

	.cards {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 24px;
		align-items: start;
		margin-top: 28px;
	}

	/* Its two cards stand beside the third one, which has forms of its own. */
	form {
		display: contents;
	}

	.card {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 20px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.card h2 {
		font-size: 19px;
		line-height: 28px;
	}

	.third {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.field {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.field textarea + label {
		margin-top: 12px;
	}

	.field label,
	legend,
	.label {
		font-weight: 600;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	fieldset {
		min-width: 0;
		display: grid;
		grid-template-columns: 1fr 1fr;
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
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 48px;
		padding-inline: 12px;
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

	.menu {
		position: relative;
		display: flex;
		align-items: center;
	}

	.menu > :global(svg) {
		position: absolute;
		right: 14px;
		color: var(--text-2);
		pointer-events: none;
	}

	select {
		appearance: none;
		width: 100%;
		min-height: 50px;
		padding: 0 44px 0 14px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
		text-overflow: ellipsis;
		cursor: pointer;
	}

	select:hover {
		border-color: var(--border-hover);
	}

	option {
		background: var(--surface);
	}

	.check {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		font-weight: 600;
		cursor: pointer;
	}

	.slug {
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
		overflow-wrap: anywhere;
	}

	summary {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		color: var(--teal);
		font-size: 16px;
		font-weight: 600;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	details[open] > summary > :global(svg) {
		transform: rotate(180deg);
	}

	details .field {
		margin-top: 8px;
	}

	.wrong {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.preview {
		margin-top: 40px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
		scroll-margin-top: 24px;
	}

	.preview-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 24px;
		margin-bottom: 24px;
	}

	.preview h2 {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	nav {
		display: flex;
		gap: 4px;
	}

	nav a {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding-inline: 14px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	nav a:hover {
		background: var(--surface-2);
		text-decoration: none;
	}

	nav a[aria-current] {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	@media (max-width: 1099.98px) {
		.cards {
			grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
		}
	}

	@media (max-width: 700px) {
		.card,
		.preview {
			padding: 20px 16px;
		}
	}
</style>
