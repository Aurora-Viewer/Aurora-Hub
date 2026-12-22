import IconModeration from '@tabler/icons-svelte/icons/clipboard-check';
import { can, type Right, type Role } from '#lib/roles.ts';

/** The pages of the team, in the order of the header's menu. */
const PAGES = [
	{ name: 'moderation', address: '/moderation', right: 'moderation', icon: IconModeration }
] as const satisfies { name: string; address: string; right: Right; icon: typeof IconModeration }[];

export type TeamPage = (typeof PAGES)[number];

/** How much waits on each page, for the person who looks. */
export type Waiting = Partial<Record<TeamPage['name'], number>>;

/** Those that this role opens. */
export const teamPagesFor = (role: Role | undefined): TeamPage[] =>
	PAGES.filter((page) => can(role, page.right));

export const isTeamPage = (route: string | null): boolean =>
	PAGES.some((page) => route?.startsWith(page.address));
