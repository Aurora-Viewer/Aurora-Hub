import IconSettings from '@tabler/icons-svelte/icons/adjustments-horizontal';
import IconModeration from '@tabler/icons-svelte/icons/clipboard-check';
import IconMembers from '@tabler/icons-svelte/icons/users';
import { can, type Holder, type Right } from '#lib/roles.ts';

/** The pages of the team, in the order of the header's menu. */
const PAGES = [
	{ name: 'moderation', address: '/moderation', right: 'moderation', icon: IconModeration },
	{ name: 'members', address: '/members', right: 'members', icon: IconMembers },
	{ name: 'settings', address: '/settings', right: 'settings', icon: IconSettings }
] as const satisfies { name: string; address: string; right: Right; icon: typeof IconModeration }[];

export type TeamPage = (typeof PAGES)[number];

/** How much waits on each page, for the person who looks. */
export type Waiting = Partial<Record<TeamPage['name'], number>>;

/** Those that this person's role opens. */
export const teamPagesFor = (who: Holder | undefined): TeamPage[] =>
	PAGES.filter((page) => can(who, page.right));

export const isTeamPage = (route: string | null): boolean =>
	PAGES.some((page) => route?.startsWith(page.address));
