<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import IconWorld from '@tabler/icons-svelte/icons/world';
	import { getI18n } from '#lib/i18n/context.ts';
	import { isLocale, LOCALE_COOKIE, LOCALE_NAMES, LOCALES, type Locale } from '#lib/i18n/index.ts';

	let { locale }: { locale: Locale } = $props();
	const i18n = getI18n();

	const ONE_YEAR = 365 * 24 * 60 * 60;

	async function choose(value: string) {
		if (!isLocale(value)) return;
		const secure = location.protocol === 'https:' ? '; secure' : '';
		document.cookie = `${LOCALE_COOKIE}=${value}; path=/; max-age=${String(ONE_YEAR)}; samesite=lax${secure}`;
		await refreshAll();
	}
</script>

<label>
	<IconWorld size={20} aria-hidden="true" />
	<span class="read-out">{i18n.t.header.language}</span>
	<select value={locale} onchange={(event) => choose(event.currentTarget.value)}>
		{#each LOCALES as known (known)}
			<option value={known} lang={known}>{LOCALE_NAMES[known]}</option>
		{/each}
	</select>
</label>

<style>
	label {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		padding-inline: 12px;
		border-radius: var(--radius);
		color: var(--text-2);
	}

	label:hover {
		background: var(--surface-2);
	}

	select {
		min-height: 44px;
		border: 0;
		background: transparent;
		color: var(--text);
		font-size: 15px;
		font-weight: 600;
		cursor: pointer;
	}

	option {
		background: var(--surface);
		color: var(--text);
	}
</style>
