import IconSettings from '@tabler/icons-svelte/icons/adjustments-horizontal';
import IconCalendar from '@tabler/icons-svelte/icons/calendar-event';
import IconCrashes from '@tabler/icons-svelte/icons/device-desktop-x';
import IconModeration from '@tabler/icons-svelte/icons/clipboard-check';
import IconReviews from '@tabler/icons-svelte/icons/git-pull-request';
import IconInbox from '@tabler/icons-svelte/icons/inbox';
import IconWork from '@tabler/icons-svelte/icons/list-check';
import IconTasks from '@tabler/icons-svelte/icons/layout-kanban';
import IconFeed from '@tabler/icons-svelte/icons/messages';
import IconReleases from '@tabler/icons-svelte/icons/rocket';
import IconTests from '@tabler/icons-svelte/icons/test-pipe';
import IconMembers from '@tabler/icons-svelte/icons/users';
import IconBlog from '@tabler/icons-svelte/icons/writing';
import type { Reader } from '#lib/moderation.ts';
import { can, isTeam, type Right } from '#lib/roles.ts';
import { seesAllTests } from '#lib/tests.ts';
import { seesWork } from '#lib/work.ts';

/** The pages of the team, in the order of the header's menu. */
const PAGES = [
	{ name: 'feed', address: '/feed', icon: IconFeed },
	{ name: 'work', address: '/work', right: 'assign', icon: IconWork },
	{ name: 'tasks', address: '/tasks', right: 'tasks', icon: IconTasks },
	{ name: 'tests', address: '/tests', right: 'test-bench', icon: IconTests },
	{ name: 'moderation', address: '/moderation', right: 'moderation', icon: IconModeration },
	{ name: 'inbox', address: '/inbox', right: 'requests', icon: IconInbox },
	{ name: 'reviews', address: '/reviews', right: 'answer-reviews', icon: IconReviews },
	{ name: 'calendar', address: '/calendar', right: 'calendar', icon: IconCalendar },
	{ name: 'releases', address: '/releases', right: 'releases', icon: IconReleases },
	{ name: 'crashes', address: '/crashes', right: 'crashes', icon: IconCrashes },
	{ name: 'blog', address: '/blog', right: 'blog', icon: IconBlog },
	{ name: 'members', address: '/members', right: 'members', icon: IconMembers },
	{ name: 'settings', address: '/settings', right: 'settings', icon: IconSettings }
] as const satisfies {
	name: string;
	address: string;
	/** None for the page that the whole team has. */
	right?: Right;
	icon: typeof IconModeration;
}[];

export type TeamPage = (typeof PAGES)[number];

/** How much waits on each page, for the person who looks. */
export type Waiting = Partial<Record<TeamPage['name'], number>>;

/** Those that this person's role opens. Who holds work has a page of it without giving any. */
export const teamPagesFor = (who: Reader | undefined): TeamPage[] =>
	PAGES.filter((page) => {
		if (page.name === 'feed') return isTeam(who?.role);
		// A tester has this page too, and no menu of the team: the header shows it to them.
		if (page.name === 'tests') return seesAllTests(who);
		return page.name === 'work' ? seesWork(who) : can(who, page.right);
	});

export const isTeamPage = (route: string | null): boolean =>
	PAGES.some((page) => route?.startsWith(page.address));
