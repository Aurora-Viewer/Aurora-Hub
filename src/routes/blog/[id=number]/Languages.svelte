<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconAdd from '@tabler/icons-svelte/icons/plus';
	import IconRemove from '@tabler/icons-svelte/icons/x';
	import { blogPostAddress } from '#lib/address.ts';
	import { FIRST_LANGUAGE, OTHER_LANGUAGES, type BlogPage } from '#lib/blog.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Locale } from '#lib/i18n/index.ts';

	// The languages of a post: one goes from one to the other, adds one, and takes one out.
	interface Props {
		post: BlogPage;
		/** The one that is written, and how long it is by now. */
		here: Locale;
		length: { count: number; minutes: number };
		/** Taken out a moment ago. */
		removed: Locale | undefined;
		/** What is written is saved before anything else. */
		send: SubmitFunction;
	}
	let { post, here, length, removed, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
	const missing = $derived(
		OTHER_LANGUAGES.filter((one) => !post.versions.some(({ language }) => language === one))
	);
</script>

<aside aria-labelledby="languages">
	<h2 id="languages">{t.versions}</h2>
	<ul>
		{#each post.versions as version (version.language)}
			{@const { language } = version}
			{@const { count, minutes } =
				language === here ? length : { count: version.length, minutes: version.minutes }}
			<li class:here={language === here}>
				<a
					href={blogPostAddress(post.id, { language })}
					aria-current={language === here ? 'true' : undefined}
				>
					<strong>{t.languages[language]}</strong>
					<span>{t.length(count, minutes, language)}</span>
				</a>
				{#if language !== FIRST_LANGUAGE}
					{@const label = t.removeVersion(t.languages[language])}
					<form method="POST" action="?/removeText&language={language}" use:enhance={send}>
						<button class="remove" aria-label={label} title={label}>
							<IconRemove size={18} aria-hidden="true" />
						</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
	<div class="result" role="status">
		{#if removed}
			<p><IconDone size={20} aria-hidden="true" />{t.did.removed(t.languages[removed])}</p>
			<form method="POST" action="?/addText&language={removed}" use:enhance={send}>
				<button class="text-link">{i18n.t.teamHalf.undo}</button>
			</form>
		{/if}
	</div>
	{#each missing.filter((one) => one !== removed) as language (language)}
		<form method="POST" action="?/addText&language={language}" use:enhance={send}>
			<button class="text-link">
				<IconAdd size={20} aria-hidden="true" />{t.addVersion(t.languages[language])}
			</button>
		</form>
	{/each}
	<p class="hint">{t.versionsHint}</p>
</aside>

<style>
	aside {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 4px;
	}

	h2 {
		margin-bottom: 8px;
		font-size: 17px;
		line-height: 26px;
	}

	ul {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	li {
		display: flex;
		align-items: center;
		border-radius: var(--radius);
	}

	li:hover {
		background: var(--surface-2);
	}

	li.here {
		background: var(--violet-soft);
	}

	a {
		flex: 1;
		min-width: 0;
		padding: 10px 14px;
		color: var(--text);
	}

	a:hover {
		text-decoration: none;
	}

	a strong,
	a span {
		display: block;
	}

	a strong {
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.here strong {
		color: var(--violet-text);
	}

	a span {
		color: var(--text-2);
		font-size: 14px;
		line-height: 20px;
		font-variant-numeric: tabular-nums;
	}

	.remove {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	.remove:hover {
		color: var(--text);
	}

	.result {
		padding-left: 14px;
	}

	aside > form {
		padding-left: 10px;
	}

	.hint {
		margin-top: 12px;
		padding-left: 14px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}
</style>
