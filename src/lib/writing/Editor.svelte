<script lang="ts">
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconQuote from '@tabler/icons-svelte/icons/blockquote';
	import IconBold from '@tabler/icons-svelte/icons/bold';
	import IconCode from '@tabler/icons-svelte/icons/code';
	import IconHidden from '@tabler/icons-svelte/icons/eye-off';
	import IconHeading from '@tabler/icons-svelte/icons/h-2';
	import IconSubheading from '@tabler/icons-svelte/icons/h-3';
	import IconItalic from '@tabler/icons-svelte/icons/italic';
	import IconLink from '@tabler/icons-svelte/icons/link';
	import IconBullets from '@tabler/icons-svelte/icons/list';
	import IconNumbers from '@tabler/icons-svelte/icons/list-numbers';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import IconPicture from '@tabler/icons-svelte/icons/photo-plus';
	import IconStrike from '@tabler/icons-svelte/icons/strikethrough';
	import IconClose from '@tabler/icons-svelte/icons/x';
	import { resolve } from '$app/paths';
	import { MOST_PICTURES, type PictureRow } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { ArticleBox, Written } from './box.ts';
	import type { Now, Place, Tool, Writer } from './edit.ts';
	import { isWebAddress } from './markdown.ts';
	import { PICTURE_TYPES, shrink } from './shrink.ts';
	import './written.css';

	// The one box where people write, with its pictures. Without JavaScript it is a plain field that
	// takes Markdown, and the form that holds it is sent the same way.
	interface Props {
		id: string;
		name: string;
		text?: string;
		/** The pictures it already has, when it is changed. */
		pictures?: PictureRow[];
		label?: string | undefined;
		labelledby?: string | undefined;
		describedby?: string | undefined;
		placeholder?: string | undefined;
		invalid?: boolean;
		/** It is being sent. */
		busy?: boolean;
		/** Room for more, a post says more than a comment. */
		tall?: boolean;
		/** Its tools are under the text, beside its buttons: a comment starts with an empty line. */
		toolsBelow?: boolean;
		/** Words only. */
		noPictures?: boolean;
		/** A whole article, with headings, and with its pictures in its text. */
		article?: ArticleBox | undefined;
		/** What its last line says, when it is not how to add a picture. */
		hint?: string | undefined;
		onchange?: (what: Written) => void;
		/** The buttons of the form, on the last line of the box. */
		actions?: Snippet | undefined;
	}
	let {
		id,
		name,
		text = '',
		pictures = [],
		label,
		labelledby,
		describedby,
		placeholder,
		invalid = false,
		busy = false,
		tall = false,
		toolsBelow = false,
		noPictures = false,
		article,
		hint,
		onchange,
		actions
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.editor);

	const TOOLS: { tool: Tool; icon: typeof IconBold; keys?: string; sign?: string }[] = [
		{ tool: 'bold', icon: IconBold, keys: 'B' },
		{ tool: 'italic', icon: IconItalic, keys: 'I' },
		{ tool: 'strike', icon: IconStrike, keys: 'Shift+X' }
	];
	const HEADINGS: typeof TOOLS = [
		{ tool: 'heading', icon: IconHeading, sign: '##' },
		{ tool: 'subheading', icon: IconSubheading, sign: '###' }
	];
	const BLOCKS = $derived<typeof TOOLS>([
		...(article ? HEADINGS : []),
		{ tool: 'bullets', icon: IconBullets, keys: 'Shift+8' },
		{ tool: 'numbers', icon: IconNumbers, keys: 'Shift+7' },
		{ tool: 'quote', icon: IconQuote, keys: 'Shift+9' },
		{ tool: 'code', icon: IconCode, keys: 'E' }
	]);

	interface Picture {
		key: string;
		adult: boolean;
		/** Where this browser finds it, to show it. */
		from: string;
		/** A new one, or else the number of one it already has. */
		file?: File;
		id?: string;
	}

	let area: HTMLTextAreaElement;
	let paper: HTMLDivElement;
	let tools: HTMLDivElement;
	let files = $state<HTMLInputElement>();
	let writer = $state.raw<Writer>();
	let now = $state.raw<Now>(untrack(() => ({ text, empty: text === '', on: [], link: undefined })));
	let mac = $state(false);

	const already = (rows: PictureRow[]): Picture[] =>
		rows.map((row) => ({
			key: row.id,
			id: row.id,
			adult: row.adult,
			from: resolve('/pictures/[id=uuid]/[size=size]', { id: row.id, size: 'small' })
		}));
	let shown = $state<Picture[]>(untrack(() => already(pictures)));
	let reading = $state(0);
	let problem = $state('');
	let dropping = $state(false);
	let said = $state('');

	let linking = $state(false);
	let address = $state('');
	let addressWrong = $state(false);
	let addressField = $state<HTMLInputElement>();

	const tell = () => onchange?.({ text: now.text, pictures: shown.length });

	const attributes = () => {
		const all: Record<string, string | undefined> = {
			id,
			class: 'written',
			role: 'textbox',
			'aria-multiline': 'true',
			'aria-label': label,
			'aria-labelledby': labelledby,
			'aria-describedby': describedby,
			'aria-invalid': invalid ? 'true' : undefined,
			'aria-readonly': busy ? 'true' : undefined
		};
		return Object.fromEntries(
			Object.entries(all).filter((one): one is [string, string] => one[1] !== undefined)
		);
	};
	$effect(() => {
		// What the box says of itself changes with these.
		void [label, labelledby, describedby, invalid, busy];
		writer?.refresh();
	});

	onMount(() => {
		mac = /Mac|iPhone|iPad/.test(navigator.platform);
		const { form } = area;
		let gone = false;
		void import('./edit.ts').then(async ({ Writer: Open }) => {
			if (gone) return;
			// What was typed before this was ready stays, and so does the cursor or the selection.
			const typing = document.activeElement === area;
			const { value, selectionStart, selectionEnd } = area;
			writer = new Open(paper, {
				text: value,
				article: article && {
					has: article.has,
					address: (picture) =>
						resolve('/pictures/[id=uuid]/[size=size]', { id: picture, size: 'large' }),
					words: { describe: t.describe, remove: t.remove }
				},
				attributes,
				busy: () => busy,
				onchange: (what) => {
					// The cursor moved, or it was just put here: nothing was written.
					const same = what.text === now.text;
					now = what;
					if (!same) tell();
				},
				onpictures: (chosen) => void add(chosen),
				onlink: () => void openLink(),
				onsend: () => {
					form?.requestSubmit();
				}
			});
			now = writer.now();
			await tick();
			if (typing) writer.goOn(value, selectionStart, selectionEnd);
		});

		// The files go with the form, whoever sends it.
		const fill = ({ formData }: FormDataEvent) => {
			let place = 0;
			for (const { file, id: known, adult } of shown) {
				if (file) {
					formData.append('picture', file, file.name);
					if (adult) formData.append('adult', String(place));
					place++;
				} else if (known) {
					formData.append('kept', known);
					if (adult) formData.append('kept-adult', known);
				}
			}
		};
		// Sent while a picture is still being read: it waits for it.
		const wait = (event: SubmitEvent) => {
			if (reading === 0) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			const { submitter } = event;
			whenRead = () => {
				form?.requestSubmit(submitter);
			};
		};
		form?.addEventListener('formdata', fill);
		form?.addEventListener('submit', wait, { capture: true });
		return () => {
			gone = true;
			form?.removeEventListener('formdata', fill);
			form?.removeEventListener('submit', wait, { capture: true });
			writer?.close();
			shown.forEach(forget);
		};
	});
	let whenRead: (() => void) | undefined;

	function forget({ file, from }: Picture) {
		if (file) URL.revokeObjectURL(from);
	}

	async function add(chosen: Iterable<File>, dropped?: DragEvent) {
		if (busy || noPictures) return;
		problem = '';
		if (article) await addIn(article, chosen, writer?.keepPlace(dropped));
		else await addUnder(chosen);
		if (reading > 0) return;
		const send = whenRead;
		whenRead = undefined;
		await tick();
		// An article goes without the picture that was refused.
		if (!problem || article) send?.();
	}

	/** In the text, one after the other. */
	async function addIn({ send }: ArticleBox, chosen: Iterable<File>, place: Place | undefined) {
		if (!place) return;
		for (const file of chosen) {
			reading++;
			const ready = await shrink(file);
			const sent = ready ? await send(ready) : { wrong: t.wrongPicture(file.name) };
			reading--;
			if ('id' in sent) writer?.putPicture(place, sent.id);
			else problem = sent.wrong;
		}
		writer?.freePlace(place);
	}

	/** Under the text. */
	async function addUnder(chosen: Iterable<File>) {
		for (const file of chosen) {
			if (shown.length + reading >= MOST_PICTURES) {
				problem = t.tooManyPictures(MOST_PICTURES);
				break;
			}
			reading++;
			const ready = await shrink(file);
			reading--;
			if (!ready) {
				problem = t.wrongPicture(file.name);
				continue;
			}
			shown.push({
				key: crypto.randomUUID(),
				file: ready,
				from: URL.createObjectURL(ready),
				adult: false
			});
			if (file.type === 'image/gif') said = t.still;
		}
		tell();
	}

	/** The pictures can be dropped anywhere in the box. */
	function hover(event: DragEvent) {
		if (noPictures || !event.dataTransfer?.types.includes('Files')) return;
		event.preventDefault();
		dropping = true;
	}
	function drop(event: DragEvent) {
		dropping = false;
		const dropped = event.dataTransfer?.files;
		if (!dropped?.length) return;
		event.preventDefault();
		event.stopPropagation();
		void add([...dropped], event);
	}

	async function remove(place: number) {
		const [gone] = shown.splice(place, 1);
		if (gone) forget(gone);
		problem = '';
		tell();
		await tick();
		// The next one, or the button that adds some.
		const next = tools.parentElement?.querySelectorAll<HTMLElement>('.picture .remove');
		(
			next?.[Math.min(place, next.length - 1)] ??
			(files?.previousElementSibling as HTMLElement | null)
		)?.focus();
	}

	async function openLink() {
		linking = true;
		address = now.link ?? '';
		addressWrong = false;
		await tick();
		addressField?.focus();
		addressField?.select();
	}
	function closeLink() {
		linking = false;
		writer?.focus();
	}
	function addLink() {
		const typed = address.trim();
		const whole = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`;
		if (!typed || !isWebAddress(whole)) {
			addressWrong = true;
			addressField?.focus();
			return;
		}
		linking = false;
		writer?.setLink(whole);
	}

	/** Left and right go from button to button, like in any toolbar. */
	let reached = $state(0);
	function walk(event: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const all = [...tools.querySelectorAll<HTMLButtonElement>('button')].filter(
			(one) => one.offsetParent !== null
		);
		const at = all.indexOf(document.activeElement as HTMLButtonElement);
		const next = all[(at + step + all.length) % all.length];
		reached = Number(next?.dataset.place);
		next?.focus();
	}
	const keysOf = (keys: string) =>
		mac ? `⌘${keys.replace('Shift+', '⇧')}` : `${t.ctrl}+${keys.replace('Shift', t.shift)}`;

	// For the page around it: box.ts.
	export function clear() {
		writer?.open('');
		area.value = '';
		if (writer) now = writer.now();
		shown.forEach(forget);
		shown = [];
		problem = '';
		said = '';
	}
	export function open(what: string) {
		area.value = what;
		writer?.open(what);
		if (writer) now = writer.now();
	}
	export function focus() {
		if (writer) writer.focus();
		else area.focus();
	}
</script>

{#snippet button(one: (typeof TOOLS)[number], place: number)}
	{@const Icon = one.icon}
	<button
		type="button"
		class={one.tool}
		data-place={place}
		tabindex={reached === place ? 0 : -1}
		aria-pressed={now.on.includes(one.tool)}
		aria-label={t[one.tool]}
		title="{t[one.tool]} ({one.sign ?? keysOf(one.keys ?? '')})"
		onclick={() => {
			writer?.press(one.tool);
		}}
	>
		<Icon size={20} aria-hidden="true" />
	</button>
{/snippet}

{#snippet wrong()}
	{#if problem}
		<p class="problem" role="alert"><IconAlert size={20} aria-hidden="true" />{problem}</p>
	{/if}
{/snippet}

<!-- The buttons and the box say what they do; this only catches the pictures dropped anywhere in it. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="editor"
	class:wrong={invalid}
	class:tall
	class:below={toolsBelow}
	class:article
	ondragover={hover}
	ondragleave={(event) => {
		if (!event.currentTarget.contains(event.relatedTarget as Node | null)) dropping = false;
	}}
	ondropcapture={drop}
>
	<!-- Of an article, it stays in view. -->
	<div class="top">
		<!-- The words selected in the box stay selected when a button is pressed. -->
		<!-- svelte-ignore a11y_interactive_supports_focus -->
		<div
			bind:this={tools}
			class="tools"
			role="toolbar"
			aria-label={t.tools}
			aria-controls={id}
			onkeydown={walk}
			onmousedown={(event) => {
				event.preventDefault();
			}}
		>
			{#each TOOLS as one, index (one.tool)}{@render button(one, index)}{/each}
			<span class="gap"></span>
			<button
				type="button"
				data-place={TOOLS.length}
				tabindex={reached === TOOLS.length ? 0 : -1}
				aria-pressed={now.link !== undefined}
				aria-expanded={linking}
				aria-label={t.link}
				title="{t.link} ({keysOf('K')})"
				onclick={() => {
					if (linking) closeLink();
					else void openLink();
				}}
			>
				<IconLink size={20} aria-hidden="true" />
			</button>
			{#each BLOCKS as one, index (one.tool)}
				{@render button(one, TOOLS.length + 1 + index)}
			{/each}
			{#if !noPictures}
				<span class="gap"></span>
				<button
					type="button"
					data-place={TOOLS.length + BLOCKS.length + 1}
					tabindex={reached === TOOLS.length + BLOCKS.length + 1 ? 0 : -1}
					aria-label={t.picture}
					title={t.picture}
					onclick={() => files?.click()}
				>
					<IconPicture size={20} aria-hidden="true" />
				</button>
				<!-- No name: its files go one by one, once they are ready. -->
				<input
					bind:this={files}
					type="file"
					accept={PICTURE_TYPES}
					multiple
					hidden
					onchange={(event) => {
						const { currentTarget } = event;
						void add([...(currentTarget.files ?? [])]);
						currentTarget.value = '';
					}}
				/>
			{/if}
		</div>

		{#if linking}
			<div class="link">
				<input
					bind:this={addressField}
					bind:value={address}
					type="url"
					inputmode="url"
					placeholder={t.linkExample}
					aria-label={t.linkAddress}
					aria-invalid={addressWrong}
					aria-describedby={addressWrong ? `${id}-link-error` : undefined}
					onkeydown={(event) => {
						if (event.key === 'Enter') {
							event.preventDefault();
							addLink();
						} else if (event.key === 'Escape') {
							event.preventDefault();
							closeLink();
						}
					}}
				/>
				<button type="button" class="add" onclick={addLink}>{t.linkAdd}</button>
				{#if now.link !== undefined}
					<button
						type="button"
						onclick={() => {
							linking = false;
							writer?.removeLink();
						}}
					>
						{t.linkRemove}
					</button>
				{/if}
				<button
					type="button"
					class="close"
					aria-label={t.close}
					title={t.close}
					onclick={closeLink}
				>
					<IconClose size={20} aria-hidden="true" />
				</button>
				{#if addressWrong}
					<p id="{id}-link-error" role="alert">{t.linkWrong}</p>
				{/if}
			</div>
		{/if}
		{#if article}{@render wrong()}{/if}
	</div>

	<div class="paper" bind:this={paper} hidden={!writer}>
		{#if now.empty && placeholder}
			<p class="example" aria-hidden="true">{placeholder}</p>
		{/if}
	</div>
	<textarea
		bind:this={area}
		id={writer ? undefined : id}
		{name}
		hidden={!!writer}
		readonly={busy}
		{placeholder}
		aria-label={label}
		aria-labelledby={labelledby}
		aria-describedby={describedby}
		aria-invalid={invalid}
		bind:value={
			() => now.text,
			(typed) => {
				now = { ...now, text: typed, empty: typed === '' };
				tell();
			}
		}></textarea>

	{#if shown.length > 0 || (reading > 0 && !article)}
		<ul class="pictures" aria-label={t.pictures}>
			{#each shown as picture, index (picture.key)}
				<li class="picture">
					<span class="frame" class:adult={picture.adult}>
						<img src={picture.from} alt={t.pictureAt(index + 1)} />
						{#if picture.adult}<IconHidden size={24} aria-hidden="true" />{/if}
						<button
							type="button"
							class="remove"
							aria-label={t.removePicture(index + 1)}
							title={t.removePicture(index + 1)}
							onclick={() => remove(index)}
						>
							<IconClose size={16} stroke={2.6} aria-hidden="true" />
						</button>
					</span>
					<label title={t.adultHint}>
						<input
							type="checkbox"
							bind:checked={picture.adult}
							onchange={() => {
								if (picture.adult) said = t.adultHint;
								tell();
							}}
						/>
						{t.adult}
					</label>
				</li>
			{/each}
			{#if reading > 0}
				<li class="picture">
					<span class="frame"><IconLoader class="spin" size={24} aria-hidden="true" /></span>
				</li>
			{/if}
		</ul>
	{/if}
	{#if !article}{@render wrong()}{/if}
	{#if !noPictures}
		<noscript>
			<p class="plain">
				<label>
					{t.picture} <input type="file" name="picture" accept={PICTURE_TYPES} multiple />
				</label>
				{#if !article}
					<label><input type="checkbox" name="adult" value="all" /> {t.adultAll}</label>
				{/if}
			</p>
		</noscript>
	{/if}

	<div class="foot">
		<p class="hint" class:said role="status">
			{#if article && reading > 0}{t.adding}{:else}{said || (hint ?? t.paste)}{/if}
		</p>
		{@render actions?.()}
	</div>
	{#if dropping}<p class="drop" aria-hidden="true"><IconPicture size={24} />{t.drop}</p>{/if}
</div>

<style>
	.editor {
		position: relative;
		width: 100%;
		border: 1px solid var(--field-border);
		border-radius: var(--radius-card);
		background: var(--field);
	}

	.editor:hover {
		border-color: var(--border-hover);
	}

	.editor:focus-within {
		border-color: var(--violet);
	}

	.editor.wrong {
		border-color: var(--danger);
	}

	/* The whole box shows where the typing goes. */
	.editor:has(.paper :global(.ProseMirror:focus-visible)),
	.editor:has(textarea:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		padding: 4px 6px;
		border-bottom: 1px solid var(--divider);
	}

	@media (scripting: none) {
		.tools {
			display: none;
		}
	}

	.gap {
		width: 1px;
		height: 20px;
		margin-inline: 6px;
		background: var(--border);
	}

	.tools button {
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	.tools button:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.tools button[aria-pressed='true'] {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.link {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 8px;
		border-bottom: 1px solid var(--divider);
	}

	.link input {
		flex: 1;
		min-width: 180px;
		height: 44px;
		padding-inline: 12px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--bg);
		font-size: 16px;
	}

	.link input[aria-invalid='true'] {
		border-color: var(--danger);
	}

	.link button {
		min-height: 44px;
		padding-inline: 14px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		font-size: 15px;
		font-weight: 600;
		cursor: pointer;
	}

	.link button:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.link .add {
		background: var(--surface-2);
		color: var(--text);
	}

	.link .add:hover {
		background: var(--surface-2-hover);
	}

	.link .close {
		width: 44px;
		display: grid;
		place-items: center;
		padding: 0;
	}

	.link p {
		width: 100%;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.paper {
		position: relative;
	}

	.paper :global(.ProseMirror),
	textarea {
		display: block;
		width: 100%;
		min-height: 104px;
		max-height: 60vh;
		overflow-y: auto;
		padding: 14px 16px;
		scroll-margin-block: 160px;
	}

	.paper :global(.ProseMirror) {
		position: relative;
		white-space: pre-wrap;
		font-variant-ligatures: none;
	}

	.tall .paper :global(.ProseMirror),
	.tall textarea {
		min-height: 176px;
	}

	/* The page scrolls, and not the box: what is written is read as it will be. */
	.article .paper :global(.ProseMirror),
	.article textarea {
		min-height: 420px;
		max-height: none;
		padding: 20px 24px;
	}

	.article .example {
		inset: 20px 24px auto;
	}

	/* The text first, then one line with the tools and the buttons. */
	.below {
		container-type: inline-size;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
	}

	.below > :global(*) {
		grid-column: 1 / -1;
	}

	.below .top {
		display: contents;
	}

	.below .link {
		grid-column: 1 / -1;
		order: 1;
		border-top: 1px solid var(--divider);
		border-bottom: 0;
	}

	.below .tools {
		grid-column: 1;
		order: 2;
		padding: 8px;
		border-bottom: 0;
	}

	.below .foot {
		grid-column: 2;
		order: 2;
		justify-content: flex-end;
	}

	/* What it says of a picture is there when there is something to say. */
	.below .hint:not(.said) {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.below .hint.said {
		flex: 1 1 200px;
	}

	.below .paper :global(.ProseMirror),
	.below textarea {
		padding: 18px 20px;
	}

	.below .example {
		inset: 18px 20px auto;
	}

	/* In a narrow box, the tools have a line of their own. */
	@container (max-width: 620px) {
		.below .tools,
		.below .foot {
			grid-column: 1 / -1;
		}

		.below .tools {
			padding-block: 4px 0;
		}
	}

	@media (scripting: none) {
		.below .foot {
			grid-column: 1 / -1;
		}
	}

	.article .top {
		position: sticky;
		z-index: 1;
		top: 0;
		border-radius: var(--radius-card) var(--radius-card) 0 0;
		background: var(--field);
	}

	.article .problem {
		padding-top: 12px;
		border-bottom: 1px solid var(--divider);
	}

	.paper :global(.ProseMirror:focus-visible),
	textarea:focus-visible {
		outline: none;
	}

	.paper[hidden],
	textarea[hidden] {
		display: none;
	}

	textarea {
		border: 0;
		background: transparent;
		resize: vertical;
		/* It grows with what is typed, where the browser knows how. */
		field-sizing: content;
	}

	textarea::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	.example {
		position: absolute;
		inset: 14px 16px auto;
		color: var(--text-3);
		white-space: pre-line;
		pointer-events: none;
	}

	.pictures {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 16px;
		padding: 4px 16px 12px;
	}

	.picture {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.frame {
		position: relative;
		width: 120px;
		height: 76px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: var(--surface-2);
	}

	.frame img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		object-fit: cover;
	}

	.frame.adult {
		overflow: hidden;
	}

	.frame.adult img {
		filter: blur(10px) brightness(0.6);
	}

	.frame > :global(svg) {
		position: relative;
	}

	/* A small cross with 44 px around it. */
	.remove {
		position: absolute;
		top: 0;
		right: 0;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: start end;
		padding: 4px;
		border: 0;
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}

	.remove > :global(svg) {
		box-sizing: content-box;
		padding: 4px;
		border-radius: var(--radius);
		background: rgb(7 11 31 / 0.82);
	}

	.remove:hover > :global(svg) {
		background: var(--danger);
		color: var(--bg);
	}

	.picture label {
		display: flex;
		align-items: center;
		gap: 6px;
		min-height: 32px;
		color: var(--text-2);
		font-size: 14px;
		line-height: 20px;
		cursor: pointer;
	}

	.problem {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		padding: 0 16px 12px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.plain {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
		padding: 0 16px 8px;
		color: var(--text-2);
		font-size: 15px;
	}

	/* In a narrow box, the browser's own button for files is wider than it. */
	.plain input {
		max-width: 100%;
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 8px;
	}

	.hint {
		flex: 1;
		min-width: 0;
		padding-inline: 8px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	.drop {
		position: absolute;
		z-index: 2;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		border: 2px dashed var(--violet);
		border-radius: inherit;
		background: rgb(14 19 48 / 0.94);
		font-weight: 600;
		pointer-events: none;
	}

	/* A finger needs more room; Markdown still writes what leaves. */
	@media (pointer: coarse) {
		.tools button {
			width: 44px;
			height: 44px;
		}

		.picture label {
			min-height: 44px;
		}
	}

	@media (max-width: 479.98px) {
		.tools :global(.strike),
		.tools :global(.code),
		.article .tools :global(:is(.subheading, .numbers)) {
			display: none;
		}

		.gap {
			margin-inline: 2px;
		}
	}
</style>
