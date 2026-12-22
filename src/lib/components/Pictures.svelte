<script lang="ts">
	import IconAdult from '@tabler/icons-svelte/icons/eye-off';
	import IconPrevious from '@tabler/icons-svelte/icons/chevron-left';
	import IconNext from '@tabler/icons-svelte/icons/chevron-right';
	import IconClose from '@tabler/icons-svelte/icons/x';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { PictureRow } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// The pictures of a text. An adult one is blurred by the server, until the reader asks for it.
	interface Props {
		pictures: PictureRow[];
		/** Smaller, in a comment. */
		small?: boolean;
		/** Nothing cut off, where someone decides about one. */
		whole?: boolean;
	}
	let { pictures, small = false, whole = false }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.pictures);

	/** Those they pressed "Show" on, or "Hide" when their profile says to show them all. */
	let pressed = $state<string[]>([]);
	const shownFirst = $derived(page.data.person?.showAdult ?? false);
	const veiled = (one: PictureRow) => one.adult && pressed.includes(one.id) === shownFirst;
	const press = (id: string) => {
		pressed = pressed.includes(id) ? pressed.filter((one) => one !== id) : [...pressed, id];
	};
	const file = (id: string, size: 'large' | 'small' | 'blurred') =>
		resolve('/pictures/[id=uuid]/[size=size]', { id, size });

	let screen = $state<HTMLDialogElement>();
	let place = $state<number>();
	const opened = $derived(place === undefined ? undefined : pictures[place]);
	const clear = $derived(
		pictures.map((one, index) => ({ one, index })).filter(({ one }) => !veiled(one))
	);

	function open(event: MouseEvent, index: number) {
		// The link still opens the picture in a tab for who asks for one.
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		place = index;
		screen?.showModal();
	}
	function go(step: number) {
		const at = clear.findIndex(({ index }) => index === place);
		place = clear[(at + step + clear.length) % clear.length]?.index;
	}
</script>

{#if pictures.length > 0}
	<ul class:small class:whole>
		{#each pictures as one, index (one.id)}
			<li>
				{#if veiled(one)}
					<div class="frame">
						<img class="veil" src={file(one.id, 'blurred')} alt="" />
						<p>
							<span><IconAdult size={20} aria-hidden="true" />{t.adult}</span>
							<!-- Without JavaScript, it opens the picture. -->
							<a
								class="show"
								href={file(one.id, 'large')}
								data-sveltekit-reload
								onclick={(event) => {
									event.preventDefault();
									press(one.id);
								}}
							>
								{t.show}
							</a>
						</p>
					</div>
				{:else}
					<a
						class="frame"
						href={file(one.id, 'large')}
						data-sveltekit-reload
						aria-label={t.open(index + 1, pictures.length)}
						onclick={(event) => {
							open(event, index);
						}}
					>
						<img
							src={file(one.id, 'small')}
							alt=""
							width={one.width}
							height={one.height}
							loading="lazy"
						/>
					</a>
					{#if one.adult}
						<p class="mark">
							<IconAdult size={16} aria-hidden="true" />{t.adult}
							<button
								type="button"
								onclick={() => {
									press(one.id);
								}}
							>
								{t.hide}
							</button>
						</p>
					{/if}
				{/if}
			</li>
		{/each}
	</ul>

	<!-- Escape closes it, and so does a press beside the picture. -->
	<dialog
		bind:this={screen}
		aria-label={place === undefined ? undefined : t.alt(place + 1, pictures.length)}
		onclose={() => (place = undefined)}
		onclick={(event) => {
			if (event.target === event.currentTarget) screen?.close();
		}}
		onkeydown={(event) => {
			if (clear.length < 2) return;
			if (event.key === 'ArrowLeft') go(-1);
			if (event.key === 'ArrowRight') go(1);
		}}
	>
		{#if opened && place !== undefined}
			<img
				src={file(opened.id, 'large')}
				alt={t.alt(place + 1, pictures.length)}
				width={opened.width}
				height={opened.height}
			/>
			{#if clear.length > 1}
				<button
					class="side"
					type="button"
					aria-label={t.previous}
					onclick={() => {
						go(-1);
					}}
				>
					<IconPrevious size={28} aria-hidden="true" />
				</button>
				<button
					class="side after"
					type="button"
					aria-label={t.next}
					onclick={() => {
						go(1);
					}}
				>
					<IconNext size={28} aria-hidden="true" />
				</button>
			{/if}
			<button class="close" type="button" aria-label={t.close} onclick={() => screen?.close()}>
				<IconClose size={24} aria-hidden="true" />
			</button>
		{/if}
	</dialog>
{/if}

<style>
	ul {
		max-width: 720px;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
		gap: 12px;
		margin-top: 4px;
	}

	ul.small {
		grid-template-columns: repeat(auto-fill, minmax(min(180px, 100%), 1fr));
	}

	ul.whole {
		grid-template-columns: minmax(0, 1fr);
	}

	.frame {
		position: relative;
		display: block;
		overflow: hidden;
		aspect-ratio: 16 / 10;
		border-radius: var(--radius-card);
		background: var(--surface-2);
	}

	.frame img {
		width: 100%;
		height: 100%;
		display: block;
		object-fit: cover;
	}

	.whole .frame {
		width: fit-content;
		aspect-ratio: auto;
	}

	.whole .frame img {
		width: auto;
		height: auto;
		max-width: 100%;
		max-height: 60vh;
	}

	a.frame:hover {
		outline: 2px solid var(--border-hover);
	}

	a.frame:focus-visible {
		outline: 3px solid var(--focus);
	}

	.veil {
		filter: blur(14px) brightness(0.55);
		transform: scale(1.15);
	}

	.frame p {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 8px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
		text-align: center;
	}

	.frame p span,
	.mark {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.show {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		padding-inline: 18px;
		border-radius: var(--radius);
		background: rgb(7 11 31 / 0.78);
		color: var(--text);
	}

	.show:hover {
		background: var(--bg);
	}

	.mark {
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	.mark button {
		min-height: 44px;
		padding-inline: 8px;
		border: 0;
		background: transparent;
		color: var(--teal);
		font-weight: 600;
		cursor: pointer;
	}

	.mark button:hover {
		text-decoration: underline;
	}

	dialog {
		width: 100vw;
		height: 100dvh;
		max-width: none;
		max-height: none;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--text);
	}

	dialog[open] {
		display: grid;
		place-items: center;
	}

	dialog::backdrop {
		background: rgb(4 6 18 / 0.92);
	}

	dialog img {
		max-width: min(100vw, 1600px);
		max-height: 100dvh;
		width: auto;
		height: auto;
		object-fit: contain;
	}

	dialog button {
		position: absolute;
		width: 52px;
		height: 52px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: rgb(7 11 31 / 0.72);
		color: var(--text);
		cursor: pointer;
	}

	dialog button:hover {
		background: var(--surface-2);
	}

	.close {
		top: 12px;
		right: 12px;
	}

	.side {
		top: calc(50% - 26px);
		left: 12px;
	}

	.side.after {
		left: auto;
		right: 12px;
	}
</style>
