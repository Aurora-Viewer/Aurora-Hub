<script lang="ts">
	import IconCalendar from '@tabler/icons-svelte/icons/calendar';
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import IconDot from '@tabler/icons-svelte/icons/circle-dot';
	import IconMinus from '@tabler/icons-svelte/icons/circle-minus';
	import IconEye from '@tabler/icons-svelte/icons/eye';
	import IconRocket from '@tabler/icons-svelte/icons/rocket';
	import IconTool from '@tabler/icons-svelte/icons/tool';
	import type { PostRow, Status } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// The one table of docs/DESIGN.md, "Statuses": the same words, colours and icons everywhere.
	const LOOKS: Record<Status, { icon: typeof IconDot; color: string }> = {
		new: { icon: IconDot, color: 'var(--text-2)' },
		review: { icon: IconEye, color: 'var(--amber)' },
		planned: { icon: IconCalendar, color: 'var(--indigo)' },
		working: { icon: IconTool, color: 'var(--violet-text)' },
		fixed: { icon: IconCheck, color: 'var(--success)' },
		released: { icon: IconRocket, color: 'var(--success)' },
		declined: { icon: IconMinus, color: 'var(--text-3)' }
	};

	let { post }: { post: Pick<PostRow, 'kind' | 'status' | 'releasedIn'> } = $props();
	const i18n = getI18n();
	const look = $derived(LOOKS[post.status]);
	const Icon = $derived(look.icon);
</script>

<span style:color={look.color}>
	<Icon size={16} aria-hidden="true" />{i18n.t.status(post.kind, post.status, post.releasedIn)}
</span>

<style>
	span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 600;
	}
</style>
