<script lang="ts">
	import { untrack } from 'svelte';
	import IconClose from '@tabler/icons-svelte/icons/x';
	import { refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import type { BellLine } from '#lib/bell.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import NewsLine from './NewsLine.svelte';

	// What just came, shown once for a few seconds in a corner. It stays in the bell.
	let { rows, at }: { rows: BellLine[]; at: Date } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.bell.popup);

	const MOST = 3;
	const LASTS = 10_000;
	/** The page they are opening may be the one the news is about: it says it, and it is read at once. */
	const READING = 800;
	/** When the newest one that was shown came: a reload or another tab does not show it again. */
	const SHOWN = 'hub:news-shown';

	const nameOf = ({ kind, id, at }: BellLine) => `${kind} ${String(id)} ${at.toISOString()}`;
	let came = $state<string[]>([]);
	let waiting: string[] = [];
	const shown = $derived(rows.filter((row) => came.includes(nameOf(row))));

	let last = 0;
	function readLast() {
		try {
			last = Math.max(last, Number(localStorage.getItem(SHOWN)) || 0);
		} catch {
			// A browser that keeps nothing: this page remembers.
		}
		return last;
	}
	function keepLast(time: number) {
		last = time;
		try {
			localStorage.setItem(SHOWN, String(time));
		} catch {
			// The same.
		}
	}

	let coming: ReturnType<typeof setTimeout> | undefined;
	let hiding: ReturnType<typeof setTimeout> | undefined;
	function hide() {
		clearTimeout(coming);
		clearTimeout(hiding);
		came = [];
		waiting = [];
	}
	const stay = () => {
		clearTimeout(hiding);
	};
	function leave() {
		clearTimeout(hiding);
		hiding = setTimeout(hide, LASTS);
	}

	let where: string | undefined;
	$effect(() => {
		// It comes on the page they were on already: they are told, also when the page is about it.
		const isLive = page.url.pathname === where;
		where = page.url.pathname;
		// Whoever comes back to this tab reads the bell again, and gets it then.
		if (document.visibilityState !== 'visible') return;
		const since = readLast();
		const names = rows.filter((row) => row.unread && row.at.getTime() > since).map(nameOf);
		if (names.length === 0) return;
		keepLast(Math.max(...rows.map((row) => row.at.getTime())));
		// The bell shows the same.
		if (document.querySelector('[aria-controls="bell"][aria-expanded="true"]')) return;
		if (isLive) {
			came = [...untrack(() => came), ...names];
			leave();
			return;
		}
		clearTimeout(coming);
		waiting = [...waiting, ...names];
		coming = setTimeout(() => {
			const still = rows.filter((row) => row.unread).map(nameOf);
			came = [...came, ...waiting.filter((name) => still.includes(name))];
			waiting = [];
			if (came.length > 0) leave();
		}, READING);
	});
	$effect(() => () => {
		clearTimeout(coming);
		clearTimeout(hiding);
	});

	function closeForBell({ target }: MouseEvent) {
		if (target instanceof Element && target.closest('[aria-controls="bell"]')) hide();
	}
	function follow(event: MouseEvent) {
		const link = event.currentTarget;
		hide();
		// The news is about the page they are on: it reads itself again.
		if (link instanceof HTMLAnchorElement && link.pathname === page.url.pathname) void refreshAll();
	}
</script>

<svelte:window onclick={closeForBell} />

<!-- It is there before what it says, so that it is read out. -->
<div class="corner" role="status">
	{#if shown.length > 0}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="popup"
			onpointerenter={stay}
			onpointerleave={leave}
			onfocusin={stay}
			onfocusout={leave}
		>
			<div class="lines">
				{#each shown.slice(0, MOST) as row (nameOf(row))}
					<NewsLine {row} {at} onclick={follow} />
				{/each}
				{#if shown.length > MOST}<p>{t.more(shown.length - MOST)}</p>{/if}
			</div>
			<button type="button" title={t.close} aria-label={t.close} onclick={hide}>
				<IconClose size={20} aria-hidden="true" />
			</button>
		</div>
	{/if}
</div>

<style>
	/* Over the page, under the menus of the header. */
	.corner {
		position: fixed;
		z-index: 15;
		right: 24px;
		bottom: 24px;
		width: min(400px, 100vw - 32px);
		pointer-events: none;
	}

	.popup {
		display: flex;
		align-items: flex-start;
		gap: 4px;
		padding: 8px;
		border: 1px solid var(--violet);
		border-radius: var(--radius-card);
		background: var(--surface);
		box-shadow: 0 12px 32px rgb(0 0 0 / 0.5);
		pointer-events: auto;
		animation: come 0.25s ease-out;
	}

	@keyframes come {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}

	.lines {
		min-width: 0;
		flex: 1;
	}

	p {
		padding: 4px 12px 8px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	button {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	button:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	@media (max-width: 699.98px) {
		.corner {
			right: 16px;
			bottom: 16px;
		}
	}
</style>
