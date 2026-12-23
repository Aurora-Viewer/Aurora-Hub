<script lang="ts">
	import { untrack } from 'svelte';
	import { deserialize, enhance } from '$app/forms';
	import { snapshot } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconLive from '@tabler/icons-svelte/icons/world';
	import { lengthOf, type BlogPage, type BlogRefusal, type BlogText } from '#lib/blog.ts';
	import { LONGEST_TITLE } from '#lib/board.ts';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Locale } from '#lib/i18n/index.ts';
	import type { ArticleBox, WritingBox } from '#lib/writing/box.ts';
	import Editor from '#lib/writing/Editor.svelte';
	import type { ArticleBlock } from '#lib/writing/written.ts';
	import Conflict from './Conflict.svelte';
	import Languages from './Languages.svelte';
	import PostBar from './PostBar.svelte';
	import { Saver, type Answer } from './saver.svelte.ts';

	// The first step: the title and the text in one language, saved while one writes.
	type Theirs = BlogText & { written: ArticleBlock[] };
	interface Refused extends Answer {
		theirs?: Theirs;
		/** What came without JavaScript. */
		sent?: BlogText;
	}
	interface Props {
		post: BlogPage;
		write: {
			text: BlogText;
			pictures: string[];
			english: string | undefined;
			removed: Locale | undefined;
		};
		/** What the hub refused, for who has no JavaScript. */
		refused: Refused | undefined;
	}
	let { post, write, refused }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
	const { language } = untrack(() => write.text);

	let title = $state(untrack(() => refused?.sent?.title ?? write.text.title));
	let body = $state(untrack(() => refused?.sent?.body ?? write.text.body));
	let theirs = $state.raw<Theirs | undefined>(untrack(() => refused?.theirs));
	let form = $state<HTMLFormElement>();
	let editor: WritingBox;

	const saver = new Saver<Refused>({
		version: untrack(() => write.text.version),
		form: () => form,
		// What is on the site is seen by everyone: not every half of a word.
		wait: () => (post.state === 'published' ? 3000 : 1000),
		onrefused: (answer) => (theirs = answer.theirs),
		leave: () => t.leave
	});
	const why = $derived(saver.why ?? (saver.is === 'saved' ? refused?.why : undefined));
	const length = $derived(lengthOf(body, language));

	// The page closed before it was saved: it is still there when it opens again.
	snapshot<{ title: string; body: string } | undefined>({
		id: `blog-${untrack(() => String(post.id))}-${language}`,
		capture: () => (saver.is === 'saved' ? undefined : { title, body }),
		restore: (kept) => {
			if (!kept) return;
			({ title, body } = kept);
			editor.open(body);
			saver.touched();
		}
	});

	const added = [...untrack(() => write.pictures)];
	const article: ArticleBox = {
		has: (id) => added.includes(id),
		send: async (file) => {
			const sent = new FormData();
			sent.set('picture', file, file.name);
			const headers = { accept: 'application/json', 'x-sveltekit-action': 'true' };
			try {
				const came = await fetch('?/picture', { method: 'POST', headers, body: sent });
				const answer = deserialize<{ picture: string }, { why?: BlogRefusal }>(await came.text());
				if (answer.type === 'success' && answer.data) {
					added.push(answer.data.picture);
					return { id: answer.data.picture };
				}
				if (answer.type === 'failure' && answer.data?.why)
					return { wrong: t.wrong[answer.data.why] };
			} catch {
				// Nothing came: it is said below.
			}
			return { wrong: i18n.t.comments.failed };
		}
	};

	function written({ text }: { text: string }) {
		body = text;
		saver.touched();
	}
	function takeTheirs() {
		if (!theirs) return;
		// They may have added some.
		for (const one of theirs.written) if (one.kind === 'picture') added.push(one.id);
		({ title, body } = theirs);
		editor.open(body);
		saver.takeTheirs(theirs.version);
		theirs = undefined;
	}
	function keepMine() {
		if (!theirs) return;
		saver.keepMine(theirs.version);
		theirs = undefined;
	}
</script>

<PostBar {post} step="write" saving={saver.is} />
{#if post.state === 'published'}
	<p class="live"><IconLive size={20} aria-hidden="true" />{t.live}</p>
{/if}

<div class="columns">
	<form
		bind:this={form}
		method="POST"
		enctype="multipart/form-data"
		action="?/text&language={language}"
		use:enhance={saver.submit}
	>
		<input type="hidden" name="version" value={theirs?.version ?? write.text.version} />
		{#if theirs}
			<Conflict onmine={keepMine} ontheirs={takeTheirs}>
				<p class="their-title">{theirs.title}</p>
				<WrittenText text={theirs.written} article />
			</Conflict>
		{/if}
		{#if write.english}<p class="english">{t.inEnglish(write.english)}</p>{/if}
		<!-- One field on a new page: nobody loses their place. -->
		<!-- svelte-ignore a11y_autofocus -->
		<textarea
			class="title"
			name="title"
			rows="1"
			maxlength={LONGEST_TITLE}
			placeholder={t.titleExample}
			aria-label={t.title[language]}
			aria-invalid={why === 'title' ? 'true' : undefined}
			aria-describedby={why ? 'wrong' : undefined}
			lang={language}
			autocomplete="off"
			autofocus={write.text.version === 'first'}
			bind:value={title}
			oninput={() => {
				saver.touched();
			}}
			onkeydown={(event) => {
				// Not while a Japanese word is being chosen.
				if (event.key !== 'Enter' || event.isComposing) return;
				event.preventDefault();
				editor.focus();
			}}></textarea>
		{#if why && why !== 'changed'}
			<p id="wrong" class="wrong" role="alert">
				<IconAlert size={20} aria-hidden="true" />{t.wrong[why]}
			</p>
		{/if}
		<Editor
			bind:this={editor}
			id="text"
			name="body"
			text={body}
			label={t.text[language]}
			placeholder={t.textExample}
			hint={t.textHint}
			invalid={why === 'text' || why === 'long'}
			{article}
			onchange={written}
		/>
		<noscript><button class="button">{t.save}</button></noscript>
	</form>

	<Languages {post} here={language} {length} removed={write.removed} send={saver.first} />
</div>

<style>
	.live {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		margin-top: 20px;
		color: var(--text-2);
	}

	.live :global(svg) {
		margin-top: 3px;
		color: var(--success);
	}

	.columns {
		display: flex;
		flex-direction: column;
		gap: 40px;
		margin-top: 28px;
	}

	form {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.english {
		margin-bottom: -12px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.title {
		width: 100%;
		padding: 6px 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		font-size: clamp(26px, 3vw, 36px);
		line-height: 1.22;
		font-weight: 700;
		letter-spacing: -0.02em;
		resize: none;
		field-sizing: content;
	}

	.title::placeholder {
		color: var(--text-3);
		opacity: 1;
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

	.their-title {
		margin-bottom: 12px;
		font-size: 22px;
		line-height: 30px;
		font-weight: 600;
	}

	@media (min-width: 1100px) {
		.columns {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 300px;
			gap: 48px;
			align-items: start;
		}
	}
</style>
