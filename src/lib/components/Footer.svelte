<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { contactAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	const i18n = getI18n();
	/** These pages lead there by themselves, or are the place. */
	const LEAD_THERE = ['/contact', '/help', '/post', '/privacy', '/requests'];
	const contact = $derived(
		!page.data.noRequests && !LEAD_THERE.some((one) => page.route.id?.startsWith(one))
	);
</script>

<footer>
	<div class="box line">
		<p>{i18n.t.footer.disclaimer}</p>
		<nav aria-label={i18n.t.footer.label}>
			<a href={resolve('/help')}>{i18n.t.footer.help}</a>
			{#if contact}<a href={contactAddress()}>{i18n.t.footer.contact}</a>{/if}
			<a href={resolve('/privacy')}>{i18n.t.footer.privacy}</a>
			<a href={resolve('/[page=soon]', { page: 'legal' })}>{i18n.t.footer.legal}</a>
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
