import IconProblem from '@tabler/icons-svelte/icons/bug';
import IconIdea from '@tabler/icons-svelte/icons/bulb';
import IconCalendar from '@tabler/icons-svelte/icons/calendar';
import IconCheck from '@tabler/icons-svelte/icons/circle-check';
import IconDot from '@tabler/icons-svelte/icons/circle-dot';
import IconMinus from '@tabler/icons-svelte/icons/circle-minus';
import IconEye from '@tabler/icons-svelte/icons/eye';
import IconRocket from '@tabler/icons-svelte/icons/rocket';
import IconTool from '@tabler/icons-svelte/icons/tool';
import IconRejected from '@tabler/icons-svelte/icons/eye-off';
import IconMerged from '@tabler/icons-svelte/icons/git-merge';
import IconHeld from '@tabler/icons-svelte/icons/hourglass';
import IconAnswered from '@tabler/icons-svelte/icons/message-circle';
import type { Hidden, Kind, Status } from '#lib/board.ts';
import type { RequestState } from '#lib/requests.ts';

export interface Look {
	icon: typeof IconDot;
	color: string;
}

export const KIND_ICONS: Record<Kind, typeof IconDot> = { problem: IconProblem, idea: IconIdea };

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

/** A post the lists do not have, where its author finds it. */
export const HIDDEN_LOOKS: Record<Hidden, Look> = {
	held: { icon: IconHeld, color: 'var(--amber)' },
	rejected: { icon: IconRejected, color: 'var(--text-3)' },
	merged: { icon: IconMerged, color: 'var(--violet-text)' }
};

/** Where a private request is. */
export const REQUEST_LOOKS: Record<RequestState, Look> = {
	waiting: { icon: IconHeld, color: 'var(--amber)' },
	answered: { icon: IconAnswered, color: 'var(--success)' },
	closed: { icon: IconCheck, color: 'var(--text-3)' }
};
