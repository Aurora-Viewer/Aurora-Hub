<script lang="ts">
	import { resolve } from '$app/paths';
	import { getI18n } from '#lib/i18n/context.ts';

	const i18n = getI18n();
	const links = ['help', 'privacy', 'legal'] as const;
</script>

<footer>
	<div class="box line">
		<p>{i18n.t.footer.disclaimer}</p>
		<nav aria-label={i18n.t.footer.label}>
			{#each links as page (page)}
				<a href={resolve('/[page=soon]', { page })}>{i18n.t.footer[page]}</a>
			{/each}
		</nav>
	</div>
</footer>

<style>
	footer {
		position: relative;
		border-top: 1px solid var(--divider);
	}

	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 24px;
		padding-block: 16px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 24px;
	}

	a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--text-2);
	}
</style>
