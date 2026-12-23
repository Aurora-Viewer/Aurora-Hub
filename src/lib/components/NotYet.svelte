<script lang="ts">
	import { boardAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// In place of a page where a resident writes, while the hub is read-only. The line on top of the
	// page says why.
	let { title }: { title: string } = $props();
	const i18n = getI18n();
</script>

<h1>{title}</h1>
<a class="button" href={boardAddress('problems', {})}>{i18n.t.maintenance.look}</a>

<style>
	.button {
		margin-top: 24px;
	}
</style>
