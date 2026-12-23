import IconProblem from '@tabler/icons-svelte/icons/bug';
import IconIdea from '@tabler/icons-svelte/icons/bulb';
import IconCalendar from '@tabler/icons-svelte/icons/calendar';
import IconCheck from '@tabler/icons-svelte/icons/circle-check';
import IconDot from '@tabler/icons-svelte/icons/circle-dot';
import IconMinus from '@tabler/icons-svelte/icons/circle-minus';
import IconFailed from '@tabler/icons-svelte/icons/circle-x';
import IconCandidate from '@tabler/icons-svelte/icons/flask';
import IconTest from '@tabler/icons-svelte/icons/map-pin';
import IconAway from '@tabler/icons-svelte/icons/plane-departure';
import IconMeeting from '@tabler/icons-svelte/icons/users';
import IconEye from '@tabler/icons-svelte/icons/eye';
import IconDriver from '@tabler/icons-svelte/icons/cpu';
import IconBack from '@tabler/icons-svelte/icons/refresh-alert';
import IconRocket from '@tabler/icons-svelte/icons/rocket';
import IconTool from '@tabler/icons-svelte/icons/tool';
import IconBacklog from '@tabler/icons-svelte/icons/circle-dashed';
import IconToDo from '@tabler/icons-svelte/icons/circle';
import IconTask from '@tabler/icons-svelte/icons/checkbox';
import IconRejected from '@tabler/icons-svelte/icons/eye-off';
import IconToWrite from '@tabler/icons-svelte/icons/file-pencil';
import IconMerged from '@tabler/icons-svelte/icons/git-merge';
import IconPull from '@tabler/icons-svelte/icons/git-pull-request';
import IconClosed from '@tabler/icons-svelte/icons/git-pull-request-closed';
import IconConflict from '@tabler/icons-svelte/icons/git-pull-request-conflict';
import IconDraft from '@tabler/icons-svelte/icons/git-pull-request-draft';
import IconHeld from '@tabler/icons-svelte/icons/hourglass';
import IconAnswered from '@tabler/icons-svelte/icons/message-circle';
import IconToChange from '@tabler/icons-svelte/icons/pencil';
import IconPaused from '@tabler/icons-svelte/icons/player-pause';
import IconGridCheck from '@tabler/icons-svelte/icons/zoom-check';
import type { BlogState } from '#lib/blog.ts';
import type { Hidden, Kind, Status } from '#lib/board.ts';
import type { CrashState } from '#lib/crashes.ts';
import type { PullStep } from '#lib/pulls.ts';
import type { EventKind } from '#lib/calendar.ts';
import type { RequestState } from '#lib/requests.ts';
import type { Column } from '#lib/tasks.ts';
import type { Verdict } from '#lib/tests.ts';

export interface Look {
	icon: typeof IconDot;
	color: string;
}

export const KIND_ICONS: Record<Kind | 'task', typeof IconDot> = {
	problem: IconProblem,
	idea: IconIdea,
	task: IconTask
};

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

/** Where a pull request is. Amber: its author has something to do. */
export const PULL_LOOKS: Record<PullStep, Look> = {
	unchanged: { icon: IconToChange, color: 'var(--amber)' },
	checks: { icon: IconFailed, color: 'var(--danger)' },
	conflict: { icon: IconConflict, color: 'var(--danger)' },
	description: { icon: IconToWrite, color: 'var(--amber)' },
	answered: { icon: IconAnswered, color: 'var(--violet-text)' },
	again: { icon: IconPull, color: 'var(--violet-text)' },
	ready: { icon: IconPull, color: 'var(--violet-text)' },
	waiting: { icon: IconHeld, color: 'var(--text-2)' },
	approved: { icon: IconCheck, color: 'var(--success)' },
	queued: { icon: IconMerged, color: 'var(--success)' },
	slot: { icon: IconHeld, color: 'var(--text-2)' },
	hold: { icon: IconPaused, color: 'var(--text-2)' },
	draft: { icon: IconDraft, color: 'var(--text-3)' },
	merged: { icon: IconMerged, color: 'var(--success)' },
	closed: { icon: IconClosed, color: 'var(--text-3)' }
};

/** Where a task is. What it shares with a post looks the same. */
export const COLUMN_LOOKS: Record<Column, Look> = {
	backlog: { icon: IconBacklog, color: 'var(--text-3)' },
	todo: { icon: IconToDo, color: 'var(--text-2)' },
	doing: { icon: IconTool, color: 'var(--violet-text)' },
	check: { icon: IconGridCheck, color: 'var(--amber)' },
	done: { icon: IconCheck, color: 'var(--success)' },
	cancelled: { icon: IconMinus, color: 'var(--text-3)' }
};

/** The events of the calendar. Only a release has a colour: it is what the others lead to. */
export const EVENT_LOOKS: Record<EventKind, Look> = {
	release: { icon: IconRocket, color: 'var(--violet-text)' },
	candidate: { icon: IconCandidate, color: 'var(--text-3)' },
	meeting: { icon: IconMeeting, color: 'var(--text-3)' },
	test: { icon: IconTest, color: 'var(--text-3)' },
	away: { icon: IconAway, color: 'var(--text-3)' }
};

/** Where a group of crashes stands. */
export const CRASH_LOOKS: Record<CrashState['is'], Look> = {
	open: { icon: IconDot, color: 'var(--text-2)' },
	driver: { icon: IconDriver, color: 'var(--indigo)' },
	fixed: { icon: IconCheck, color: 'var(--success)' },
	back: { icon: IconBack, color: 'var(--amber)' }
};

/** What someone says of a test. */
export const VERDICT_LOOKS: Record<Verdict, Look> = {
	passed: { icon: IconCheck, color: 'var(--success)' },
	failed: { icon: IconFailed, color: 'var(--danger)' },
	blocked: { icon: IconMinus, color: 'var(--text-3)' }
};
/** Nobody said anything of it yet. */
export const NO_VERDICT: Look = { icon: IconBacklog, color: 'var(--text-3)' };

/** Where a post of the blog is. */
export const BLOG_LOOKS: Record<BlogState, Look> = {
	draft: { icon: IconToChange, color: 'var(--text-2)' },
	scheduled: { icon: IconCalendar, color: 'var(--indigo)' },
	published: { icon: IconCheck, color: 'var(--success)' }
};
