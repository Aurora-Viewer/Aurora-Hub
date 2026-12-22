import IconCalendar from '@tabler/icons-svelte/icons/calendar';
import IconCheck from '@tabler/icons-svelte/icons/circle-check';
import IconDot from '@tabler/icons-svelte/icons/circle-dot';
import IconMinus from '@tabler/icons-svelte/icons/circle-minus';
import IconEye from '@tabler/icons-svelte/icons/eye';
import IconRocket from '@tabler/icons-svelte/icons/rocket';
import IconTool from '@tabler/icons-svelte/icons/tool';
import type { Status } from '#lib/board.ts';

export interface Look {
	icon: typeof IconDot;
	color: string;
}

/** The one table of docs/DESIGN.md, "Statuses": the same colours and icons everywhere. */
export const LOOKS: Record<Status, Look> = {
	new: { icon: IconDot, color: 'var(--text-2)' },
	review: { icon: IconEye, color: 'var(--amber)' },
	planned: { icon: IconCalendar, color: 'var(--indigo)' },
	working: { icon: IconTool, color: 'var(--violet-text)' },
	fixed: { icon: IconCheck, color: 'var(--success)' },
	released: { icon: IconRocket, color: 'var(--success)' },
	declined: { icon: IconMinus, color: 'var(--text-3)' }
};
