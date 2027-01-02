import type { BlogChange, LabelChange } from '../activity.ts';
import type { BlogKind, BlogRefusal, BlogState } from '../blog.ts';
import type { Kind, Source, Status } from '../board.ts';
import type { EventKind, WrongField } from '../calendar.ts';
import type { Common, Counted, CrashAsk, CrashKind } from '../crashes.ts';
import type { Mark } from '../progress.ts';
import type { NotBrought } from '../importing.ts';
import type { Repeat, RhythmName, Unit } from '../repeat.ts';
import type { Role, Switched } from '../roles.ts';
import type { SettingName } from '../settings.ts';
import type { News, TaskWhat, TestNews } from '../bell.ts';
import type { Subject } from '../github.ts';
import type { DeviceName } from '../profile.ts';
import type { MyPull } from '../pulls.ts';
import type { RequestState, Shown, Topic } from '../requests.ts';
import type { Column, Priority } from '../tasks.ts';
import type { TestGroup, Verdict } from '../tests.ts';
import { agoIn, countryIn, dayIn, monthIn, usedIn, weekdayIn } from './ago.ts';
import type { Left, Shows } from '../releases.ts';
import { daysIn, hourIn } from './days.ts';
import type { Locale } from './index.ts';

// The hub's texts in English, the language the others follow. Words: docs/SPEC.md, section 2.

const number = new Intl.NumberFormat('en');
const dollars = new Intl.NumberFormat('en', {
	style: 'currency',
	currency: 'USD',
	currencyDisplay: 'narrowSymbol',
	trailingZeroDisplay: 'stripIfInteger'
});
const list = new Intl.ListFormat('en');
const either = new Intl.ListFormat('en', { type: 'disjunction' });
const weekday = weekdayIn('en');
const month = monthIn('en');
const days = daysIn('en');
const hourOf = hourIn('en');
const plural = (count: number, one: string, other: string) =>
	`${number.format(count)} ${count === 1 ? one : other}`;

const noun = {
	problem: (count: number) => plural(count, 'problem', 'problems'),
	idea: (count: number) => plural(count, 'idea', 'ideas')
};

/** A setting, and each of its choices in words. */
interface SettingTexts {
	title: string;
	hint: string;
	choice: (value: number) => string;
}

export const en = {
	siteName: 'Aurora Hub',
	ago: agoIn('en', 'just now'),
	day: dayIn('en'),
	count: (count: number) => number.format(count),
	testSite: (version: string) =>
		`Test site: anything here can be erased at any time. Version ${version}`,

	/** The hub is read-only for residents: on top of every page. */
	maintenance: {
		title: 'Maintenance',
		strip:
			'Maintenance: the hub is read-only for now. You can look around, but not post, vote or comment yet.',
		forResidents: 'Maintenance: the hub is read-only for residents.',
		noPosts: 'You can’t post for now',
		noRequests: 'You can’t write to the team here for now',
		look: 'See the problems and ideas'
	},

	header: {
		sections: 'Hub sections',
		skip: 'Skip to the content',
		problems: 'Problems',
		ideas: 'Ideas',
		language: 'Language',
		post: 'Post',
		signIn: 'Sign in',
		signOut: 'Sign out',
		account: 'Your account',
		menu: 'Menu',
		team: 'Team',
		waiting: 'Work is waiting'
	},

	/** The team's pages, as the header names them. */
	teamPages: {
		feed: 'Team feed',
		work: 'My work',
		tasks: 'Tasks & epics',
		tests: 'Test bench',
		moderation: 'Moderation queue',
		inbox: 'Inbox',
		reviews: 'Pull requests',
		calendar: 'Calendar',
		releases: 'Releases',
		crashes: 'Crashes',
		blog: 'Blog & News',
		members: 'Members & roles',
		settings: 'Settings'
	},

	roles: {
		resident: 'Resident',
		tester: 'Tester',
		qa: 'QA team',
		moderator: 'Moderator',
		community: 'Community manager',
		developer: 'Developer',
		manager: 'Project manager',
		founder: 'Founder'
	} satisfies Record<Role, string>,

	footer: {
		label: 'Footer',
		disclaimer:
			'Aurora Viewer is a third-party viewer for Second Life®. Not affiliated with Linden Lab.',
		help: 'Help',
		contact: 'Contact the team',
		privacy: 'Privacy',
		legal: 'Legal notice'
	},

	board: {
		title: 'What’s going on?',
		intro: 'Report a problem or share an idea for Aurora Viewer.',
		searchExample: { problem: 'e.g. inventory freezes', idea: 'e.g. bigger chat text' },
		searchHint: {
			problem: 'Type a few words. We’ll show you if someone already reported it.',
			idea: 'Type a few words. We’ll show you if someone already asked for it.'
		},
		clearSearch: 'Clear search',
		sort: 'Sort:',
		sorts: {
			problem: { popular: 'Popular', new: 'New', fixed: 'Fixed' },
			idea: { popular: 'Popular', new: 'New', fixed: 'Available' }
		},
		matches: (kind: Kind, count: number, text: string) =>
			`${noun[kind](count)} ${count === 1 ? 'matches' : 'match'} “${text}”.`,
		showMore: 'Show more',
		notFound: { problem: 'Don’t see your problem?', idea: 'Don’t see your idea?' },
		signInToPost: 'Sign in to post it',
		post: 'Post it',
		emptySearch: 'Nothing like this yet.',
		noNumber: { problem: 'No problem has this number.', idea: 'No idea has this number.' },
		closest: {
			none: 'No exact match.',
			text: {
				problem: 'No problem has all these words. The closest ones are below.',
				idea: 'No idea has all these words. The closest ones are below.'
			},
			title: 'The closest ones'
		},
		empty: 'Nothing here yet.',
		emptyText: {
			problem: 'You may be the first to notice it. Tell us in a few easy steps.',
			idea: 'You may be the first to think of it. Tell us in a few easy steps.'
		},
		seeNotFixedYet: {
			problem: (count: number) => `See ${noun.problem(count)} not fixed yet`,
			idea: (count: number) => `See ${noun.idea(count)} not available yet`
		},
		seeInOther: {
			problem: (count: number) => `See ${plural(count, 'match', 'matches')} in Ideas`,
			idea: (count: number) => `See ${plural(count, 'match', 'matches')} in Problems`
		},
		how: {
			title: 'How it works',
			problem: ['Search first', 'Say “Me too”', 'We tell you when it’s fixed'],
			idea: ['Search first', 'Say “I want this”', 'We tell you when it’s ready']
		}
	},

	post: {
		comments: (count: number) => plural(count, 'comment', 'comments'),
		vote: {
			problem: (count: number) => `Me too, ${plural(count, 'resident', 'residents')}`,
			idea: (count: number) => `I want this, ${plural(count, 'resident', 'residents')}`
		},
		/** On the button of its own page. */
		voteWord: { problem: 'Me too', idea: 'I want this' },
		voteToSignIn: {
			problem: (count: number) =>
				`Sign in to say Me too, ${plural(count, 'resident', 'residents')}`,
			idea: (count: number) =>
				`Sign in to say I want this, ${plural(count, 'resident', 'residents')}`
		},
		by: {
			problem: (name: string) => `Reported by ${name}`,
			idea: (name: string) => `Shared by ${name}`
		},
		byDeleted: {
			problem: 'Reported from a deleted account',
			idea: 'Shared from a deleted account'
		},
		body: { problem: 'What happened', idea: 'The idea' },
		steps: 'How to see it too',
		why: 'Why it would help',
		viewer: 'Aurora version:',
		whyVote: {
			problem: 'Have it too? The more residents, the sooner the team fixes it.',
			idea: 'Want it too? The more residents, the sooner the team builds it.'
		},
		stillVote: {
			problem: '“Me too” still counts: the team can change its mind.',
			idea: '“I want this” still counts: the team can change its mind.'
		},
		follow: 'Follow',
		following: 'Following',
		followThis: { problem: 'Follow this problem', idea: 'Follow this idea' },
		followingThis: { problem: 'Following this problem', idea: 'Following this idea' },
		signInToFollow: {
			problem: 'Follow this problem: sign in first',
			idea: 'Follow this idea: sign in first'
		},
		done: {
			voted: 'Thanks! Your vote is counted. We’ll tell you when this changes.',
			unvoted: 'Your vote is taken back.',
			followed: 'We’ll tell you when this changes.',
			unfollowed: 'We won’t tell you about it any more.',
			created: 'Thank you! It’s posted. We’ll tell you when something changes.',
			joined: 'Thanks! Your vote is counted, and your details are in the comments.',
			corrected: 'Your changes are saved.',
			unmerged: 'The merge is undone. Both posts are as they were.',
			published: 'Everyone can see it now.'
		},
		/** Where its author finds it. */
		hidden: {
			held: 'Waiting for a check',
			rejected: 'Hidden by the team',
			merged: 'Merged with a similar one'
		},
		/** A post the lists do not have, for its author and for the moderators. */
		held: {
			title: 'The team reads it first',
			mine: 'Your account is new, so your first post gets a quick check. We’ll tell you when everyone can see it.',
			theirs: 'It waits for a check. Only its author and the moderators see it.',
			open: 'Open the moderation queue'
		},
		rejected: {
			title: 'Hidden by the team',
			mine: 'Only you and the team can see this post.',
			theirs: 'Only its author and the moderators can see it.'
		},
		merged: {
			problem: (count: number) =>
				`${plural(count, 'similar problem was', 'similar problems were')} merged here`,
			idea: (count: number) =>
				`${plural(count, 'similar idea was', 'similar ideas were')} merged here`
		},
		mergedHint: 'The votes, the details and whoever followed came along.'
	},

	/** How a post goes forward. */
	progress: {
		title: 'How it’s going',
		/** The parts of the way. */
		parts: (kind: Kind, status: Status): string => {
			if (status === 'fixed') return kind === 'problem' ? 'Fixed' : 'Built';
			return status === 'released' ? 'In an update' : en.status(kind, status, null);
		},
		earlier: 'Earlier news',
		since: (day: string) => `since ${day}`,
		/** Reached. */
		reached: (kind: Kind, status: Status, version: string | null): string => {
			const problem = kind === 'problem';
			switch (status) {
				case 'new':
					return 'Posted here';
				case 'review':
					return 'The team is looking into it';
				case 'planned':
					return problem ? 'The team will fix this' : 'The team will build this';
				case 'working':
					return problem ? 'A fix is being prepared' : 'It’s being built';
				case 'fixed':
					return problem
						? 'Fixed! It comes with the next update'
						: 'Built! It comes with the next update';
				case 'released':
					return version ? `Available in Aurora ${version}` : 'Available in Aurora';
				case 'declined':
					return 'Not planned';
			}
		},
		/** What happens between two parts of the way. */
		marks: (kind: Kind, mark: Mark): string =>
			mark === 'beta'
				? 'Testers can try it now in the beta'
				: kind === 'problem'
					? 'The fix is checked and approved'
					: 'It’s checked and approved',
		howToUpdate: 'How to update'
	},

	/** The part of a post only the team sees. */
	teamHalf: {
		title: 'For the team',
		start: {
			open: { problem: 'Start fixing', idea: 'Accept idea' },
			ask: 'Create the GitHub issue now?',
			hint: 'Whoever follows this post is told that the team will do it.',
			yes: 'Create issue',
			there: 'It’s already on GitHub'
		},
		link: {
			open: 'Link to GitHub',
			label: 'Which issue on GitHub?',
			hint: 'The post then goes along with it.',
			example: 'e.g. 6412, or its address',
			send: 'Link it',
			wrong: 'Write the number or the address of an open issue.',
			/** `by` is what has it. Two posts with the same issue are the same post. */
			taken: (by: Subject, forPost: boolean) => {
				if (typeof by !== 'number') {
					const what = 'task' in by ? `Task ${String(by.task)}` : `Epic ${String(by.epic)}`;
					return `${what} already has this issue.`;
				}
				return `Post ${String(by)} already has this issue.${forPost ? ' Merge the two posts.' : ''}`;
			},
			away: 'GitHub isn’t answering. Try again in a moment.',
			unlink: 'Unlink from GitHub'
		},
		issue: {
			number: (number: number) => `GitHub #${String(number)}`,
			closed: 'closed',
			waiting: 'GitHub isn’t answering. The hub will tell it by itself.',
			refused: 'GitHub said no. A founder can look at the connection in Settings.',
			nobody: (name: string) =>
				`${name} hasn’t linked a GitHub account, so nobody is assigned there.`,
			linkYours: 'Link your GitHub account to have your name on it there'
		},
		compareWith: (id: number) => `Compare with #${String(id)}`,
		/** The facts of a post, one line each. */
		status: 'Status',
		holder: 'Assigned to',
		more: 'More actions',
		change: 'Change the status',
		send: 'Save',
		cancel: 'Cancel',
		undo: 'Undo',
		version: {
			label: 'Which version of Aurora has it?',
			hint: 'It shows on the post, with how to update.',
			example: 'e.g. 0.9.17',
			wrong: 'Write its number, like 0.9.17.'
		},
		notPlanned: {
			open: 'Not planned',
			label: 'Why not? Everyone reads this.',
			example: 'e.g. The server decides this, so no viewer can change it.',
			send: 'Say not planned'
		},
		reopen: 'Reopen',
		reopenHint: 'It goes back to “Looking into it”, and whoever follows it is told.',
		update: {
			open: 'Post an update',
			/** On its button. */
			short: 'Update',
			label: 'Your update, for everyone',
			hint: 'One or two plain sentences. Whoever follows this post is told.',
			example: {
				problem: 'e.g. We found the cause. The fix is coming this week.',
				idea: 'e.g. The first pictures work. We’re making them faster.'
			},
			send: 'Post it'
		},
		question: {
			open: 'Ask a question',
			short: 'Question',
			label: {
				problem: 'Question for everyone who has this problem',
				idea: 'Question for everyone who wants this'
			},
			hint: 'It goes above the comments, and whoever follows this post is told.',
			again:
				'It takes the place of the question above the comments. The old one stays in the list.',
			example: {
				problem: 'e.g. Does it also happen right after you log in?',
				idea: 'e.g. Would a small picture be enough, or do you want a big one?'
			},
			send: 'Ask it'
		},
		merge: {
			open: 'Merge with another post',
			label: 'Which post says the same?',
			hint: 'You’ll see the two side by side before anything changes.',
			example: 'e.g. 1284, or its address',
			send: 'Compare them',
			wrong: 'Write the number or the address of another post.'
		},
		empty: 'Write a sentence, so people understand.',
		did: {
			moved: 'The status is changed.',
			declined: 'Marked as not planned. Whoever follows it is told why.',
			updated: 'Your update is posted.',
			undone: 'Undone.',
			asked: 'Your question is posted.',
			started: 'The team will do it, and the issue is on GitHub.',
			unlinked: 'It has no issue on GitHub any more.'
		},
		changed: 'Someone else just changed the status. This is the new one.',
		late: 'It’s too late to undo that.',
		failed: 'That didn’t work. Try again in a moment.'
	},

	/** The labels of the team's work: src/lib/components/Labels.svelte. */
	labels: {
		title: 'Labels',
		none: 'None yet',
		change: 'Change the labels',
		kinds: 'Kind of work',
		parts: 'Part of Aurora',
		done: 'Done',
		locked: (labels: string[]) =>
			`During the bugfix freeze, only a founder can add ${either.format(labels)}.`,
		edit: 'Edit the list',
		new: 'New label',
		example: 'e.g. snapshots',
		add: 'Add',
		name: 'Use letters and numbers, 24 at most.',
		known: 'This one is there already.',
		remove: (label: string) => `Remove “${label}”`,
		ask: (label: string) =>
			`Remove “${label}”? The posts and tasks that have it lose it. It stays on GitHub.`,
		yes: 'Yes, remove it',
		back: 'Back'
	},

	/** The bugfix freeze: a line under the header, and what it stops. */
	freeze: {
		title: 'Bugfix freeze',
		strip: (labels: string[], until: Date | null) =>
			`Bugfix freeze${until ? ` until ${weekday(until)}` : ''}: only ${either.format(labels)}.`,
		end: 'End it',
		over: 'The bugfix freeze is over.',
		stopped: (labels: string[]) =>
			`It isn’t labelled ${either.format(labels)}: it waits until the freeze ends.`,
		ask: (labels: string[]) =>
			`There’s a bugfix freeze, and this isn’t labelled ${either.format(labels)}. Create the issue anyway?`,
		yes: 'Create it anyway'
	},

	/** The issue of a task or of an epic, which only the team reads on the hub. */
	onGitHub: {
		name: 'GitHub',
		open: 'Create the GitHub issue',
		hint: 'Everyone can read it there: the title, the text and the labels.',
		linkHint: 'The two then go along together. Everyone can read the issue on GitHub.',
		did: {
			issued: 'Its issue is on GitHub.',
			unlinked: 'It has no issue on GitHub any more.'
		}
	},

	/** Who works on a post, and what matters most: on the page of a post, and src/routes/work. */
	work: {
		/** For everyone, under the progress. */
		on: (name: string, status: Status) =>
			`${name} is ${status === 'new' || status === 'review' ? 'looking into' : 'working on'} it`,
		assign: 'Assign to…',
		nobody: 'Nobody',
		worker: (name: string, holds: number) => `${name} · ${plural(holds, 'item', 'items')}`,
		/** The name of the menu, for screen readers. */
		who: 'Who works on it',
		whoOn: (title: string) => `Who works on “${title}”`,
		take: 'I’ll take it',
		letGo: 'Let go',
		highlight: {
			open: 'Highlight',
			label: 'Why does it matter? (optional)',
			hint: 'Whoever works on it sees it first, in a yellow frame. Only the team knows.',
			example: 'e.g. It stops people from logging in.',
			remove: 'Remove the highlight',
			tag: 'Super important'
		},
		did: {
			assigned: (name: string) => `Assigned to ${name}.`,
			taken: () => 'It’s yours.',
			'let-go': () => 'You let it go.',
			unassigned: () => 'It isn’t assigned any more.',
			highlighted: () => 'It’s highlighted.',
			unhighlighted: () => 'It isn’t highlighted any more.'
		},
		changed: 'Someone else just changed this. Here is how it is now.',

		mine: 'What you work on',
		mineNone: 'Nothing is assigned to you right now.',
		mineNoneHint: 'When something is, it comes here, and the bell tells you.',
		free: 'Not assigned yet',
		freeHint: 'The posts the team said yes to, and the tasks to do.',
		freeNone: 'Everything there is to do is assigned.',
		team: 'What the team works on',
		teamNone: 'Nothing is assigned to anyone else right now.',
		taking: {
			title: 'Developers can take work themselves',
			hint: 'They get an “I’ll take it” button on what isn’t assigned yet.'
		},

		/** The activity log. */
		log: {
			assigned: (name: string) => `Assigned to ${name}`,
			taken: () => 'Took a post',
			'let-go': () => 'Let go of a post',
			unassigned: (name: string) => `Not assigned to ${name} any more`,
			highlighted: 'Highlighted a post',
			unhighlighted: 'Removed a highlight',
			taking: (on: boolean) => `Developers can take work themselves: ${on ? 'on' : 'off'}`
		}
	},

	/** The team's own list of what there is to do: src/routes/tasks. */
	tasks: {
		tasks: 'Tasks',
		epics: 'Epics',
		columns: {
			backlog: 'Backlog',
			todo: 'To do',
			doing: 'In progress',
			check: 'Grid check',
			done: 'Done',
			cancelled: 'Cancelled'
		} satisfies Record<Column, string>,
		priorities: {
			low: 'Low',
			medium: 'Medium',
			high: 'High',
			urgent: 'Urgent'
		} satisfies Record<Priority, string>,

		add: 'Write a new task',
		example: 'Write a task, then press Enter',
		send: 'Add',
		empty: 'Write what there is to do first.',
		search: 'Search the tasks',
		searchExample: 'Search',
		only: 'Show',
		all: 'All tasks',
		who: 'Who',
		mine: 'Mine',
		nobody: 'Nobody’s',
		column: 'Column',
		view: 'How the tasks are shown',
		board: 'Board',
		list: 'List',
		seeAll: 'See them all',
		older: 'See the older ones',
		nothing: 'Nothing here.',
		none: 'No task found',
		noneHint: 'Try other words, or show them all.',
		showAll: 'Show all tasks',
		comments: (count: number) => plural(count, 'comment', 'comments'),

		move: (title: string) => `Move “${title}”`,
		moveTo: 'Move to',
		did: {
			added: (title: string) => `“${title}” is in the backlog.`,
			moved: (title: string, column: string) => `“${title}” is now in “${column}”.`,
			back: (title: string) => `“${title}” is back.`,
			removed: (title: string) => `“${title}” is removed.`,
			movedHere: (column: string) => `It’s now in “${column}”.`,
			undone: 'Undone.',
			saved: 'Saved.'
		},
		open: 'Open it',

		wrote: (name: string) => `${name} wrote it`,
		edit: 'Change the title or the text',
		noText: 'No details yet.',
		title: 'Title',
		text: 'Details',
		textHint: 'What has to be done, and how to see that it is. You can leave it empty.',
		save: 'Save',
		wrong: {
			title: 'It needs a title.',
			long: (most: number) => `That’s too long: ${number.format(most)} characters at most.`,
			changed:
				'Someone else changed it while you were writing. Your text is still here, and theirs is under it: put both together, then save.'
		},
		theirs: 'What it says now',

		/** Over what stands beside its text, for who listens to the page. */
		about: 'At a glance',
		holder: 'Who does it',
		priority: 'Priority',
		noPriority: 'Not said',
		epic: 'Epic',
		noEpic: 'None',
		post: 'Problem or idea',
		link: {
			open: 'Link a problem or an idea',
			label: 'Which problem or idea is it for?',
			hint: 'Its number or its address. The task is then on its page too, for the team only.',
			example: 'e.g. 214',
			send: 'Link it',
			wrong: 'There is no problem or idea with this number.',
			remove: 'Unlink it'
		},
		remove: 'Remove this task',
		/** The tasks it goes with. */
		related: {
			title: 'Related tasks',
			left: (left: number, all: number) => `${number.format(left)} left of ${number.format(all)}`,
			over: (count: number) => `${number.format(count)} done or cancelled`,
			find: 'Relate a task',
			findHint: 'Its number, its address, some words, or the title of a new one.',
			relate: 'Relate',
			relateThis: (title: string) => `Relate “${title}”`,
			add: (column: string) => `Add to “${column}”`,
			remove: (title: string) => `Unlink “${title}”`,
			already: 'It’s related already.',
			many: 'A task has 100 related tasks at most.'
		},
		said: 'Comments',
		sayExample: 'e.g. Checked on two regions, it holds.',
		sayHint: 'Write @ and a username to tell someone who manages tasks.',
		commented: 'Your comment is there.',
		history: 'History',
		events: {
			made: (who: string) => `${who} wrote the task`,
			moved: (who: string, column: string) => `${who} moved it to “${column}”`,
			assigned: (who: string, whom: string) => `${who} assigned it to ${whom}`,
			taken: (who: string) => `${who} took it`,
			'let-go': (who: string) => `${who} let it go`,
			unassigned: (who: string, whom: string) => `${who} took it from ${whom}`
		},

		/** On the page of a post, for the team. */
		ofPost: 'Tasks',

		/** The activity log. */
		log: {
			made: 'Wrote a task',
			removed: 'Removed a task',
			moved: (column: string) => `Moved a task to “${column}”`,
			assigned: (name: string) => `Assigned to ${name}`,
			taken: () => 'Took a task',
			'let-go': () => 'Let go of a task',
			unassigned: (name: string) => `Not assigned to ${name} any more`,
			highlighted: 'Highlighted a task',
			unhighlighted: 'Removed a highlight',
			epicMade: 'Started an epic',
			epicClosed: 'Closed an epic'
		},
		/** The bell, and local chat in Second Life. */
		news: (news: TaskWhat): string => {
			switch (news.what) {
				case 'assigned':
					return 'Assigned to you';
				case 'highlighted':
					return news.why ? `Highlighted: ${news.why}` : 'Highlighted';
				case 'named':
					return `${news.by ?? 'Someone'} named you in a comment`;
				case 'commented':
					return news.count === 1
						? `${news.by ?? 'Someone'} commented`
						: `${number.format(news.count)} new comments`;
			}
		}
	},
	/** The Test bench: src/routes/tests. */
	tests: {
		/** In the header, for who has no menu of the team. */
		tab: 'Tests',
		add: 'New test',
		waiting: (count: number) => `${plural(count, 'test waits', 'tests wait')} for you`,
		forYou: 'For you',
		others: 'Other tests',
		answered: 'You answered',
		nothing: 'Nothing to try right now',
		nothingHint: 'When a test asks for you, it is here, in your bell and in local chat.',
		none: 'No tests yet',
		noneHint: 'Write what to try in the viewer, step by step, and choose who tries it.',
		closed: (count: number) => plural(count, 'closed test', 'closed tests'),
		closedTitle: 'Closed tests',
		open: 'Open tests',
		closedOn: (day: string) => `Closed on ${day}`,
		passed: (count: number) => `${number.format(count)} passed`,
		failed: (count: number) => `${number.format(count)} failed`,
		blocked: (count: number) => `${number.format(count)} couldn’t test`,
		left: (count: number) => `${number.format(count)} to go`,
		due: (day: string) => `By ${day}`,
		late: (day: string) => `Was for ${day}`,
		removed: (title: string) => `“${title}” is removed.`,
		back: (title: string) => `“${title}” is back.`,
		tooLate: 'It’s too late to put it back.',

		verdicts: { passed: 'Passed', failed: 'Failed', blocked: 'Couldn’t test' } satisfies Record<
			Verdict,
			string
		>,
		groups: { tester: 'All testers', qa: 'The QA team' } satisfies Record<TestGroup, string>,
		wrote: (name: string) => `Written by ${name}`,
		edit: 'Change this test',
		steps: 'Steps',
		expect: 'Expect:',
		about: 'At a glance',
		build: 'Build',
		day: 'Done by',
		overdue: (day: string) => `${day}, overdue`,
		asked: 'Who tries it',
		noAnswer: 'No answer yet',
		task: 'Task',
		post: 'Problem or idea',
		pull: 'Pull request',

		yours: 'Your answer',
		again: 'The steps changed since your answer. How is it now?',
		more: 'Say more (optional)',
		moreExample: 'e.g. The names cover each other when I zoom in.',
		send: 'Send my answer',
		sending: 'Sending…',
		change: 'Change my answer',
		cancel: 'Cancel',
		sent: 'Thanks! Your answer is sent.',
		report: 'Report the problem',
		reportHint: 'The steps are filled in. Nothing is posted before you say so.',
		choose: 'Choose how it went.',
		changed: 'This test changed while you were trying it. Look at it again, then answer.',
		failedToSend: 'That didn’t work. Your answer is still here: try again in a moment.',

		answers: 'Answers',
		nobody: 'Nobody answered yet.',
		earlier: 'About the earlier steps',
		good: 'It’s all good: everyone who was asked passed.',
		move: 'Move the task to “Done”',
		moved: 'The task is in “Done” now.',
		close: 'Close this test',
		reopen: 'Open it again',
		closedBy: (name: string) => `Closed by ${name}`,
		didClose: 'Nobody is asked any more.',
		didOpen: 'It’s open again.',
		saved: 'It’s saved.',
		remove: 'Remove this test',
		stale: 'Someone else was faster. This is how it is now.',

		/** Where one is written. */
		form: {
			change: 'Change the test',
			from: {
				label: 'Start from a merged pull request',
				hint: 'We read its title and how to test it. Nothing changes on GitHub.',
				example: 'e.g. 214, or its address',
				send: 'Fill in',
				reading: 'Reading…',
				filled: (count: number) =>
					`Its title and ${plural(count, 'step', 'steps')} are filled in. Read them again before you send the test.`,
				noSteps: 'Its title is filled in. It doesn’t say how to test it: write the steps yourself.',
				cut: (most: number) =>
					`A test has ${number.format(most)} steps at most: the last ones are not here.`,
				none: 'This project has no pull request with this number.',
				open: 'It isn’t merged yet.',
				away: 'GitHub isn’t answering. Try again in a moment.'
			},
			title: 'What is there to try?',
			titleExample: 'e.g. Try the new mini-map in a busy place',
			stepsHint: 'Short steps, and what should happen after each one.',
			stepsAgain: 'If you change them, whoever answered is asked again.',
			step: (place: number) => `Step ${number.format(place)}`,
			text: 'What to do',
			textExample: 'e.g. Open the mini-map and zoom in',
			expect: 'What to expect',
			expectExample: 'e.g. The names of the people around you show',
			addStep: 'Add a step',
			removeStep: (place: number) => `Remove step ${number.format(place)}`,
			groups: 'Whole groups',
			people: 'People',
			others: 'Someone else',
			othersHint: 'Their username. Several of them? Put a comma between.',
			othersExample: 'e.g. nova.wren, milo.fern',
			told: 'They hear it in their bell and in local chat.',
			which: 'Which build?',
			build: 'Its name (optional)',
			buildExample: 'e.g. 0.9.18, or main of today',
			link: 'Where to get it (optional)',
			linkExample: 'https://…',
			due: 'Done by (optional)',
			for: 'What is it for?',
			task: 'A task (optional)',
			post: 'A problem or an idea (optional)',
			number: 'Its number or its address',
			send: 'Send the test',
			save: 'Save',
			wrong: {
				title: 'Give it a title.',
				steps: 'Write at least one step.',
				step: 'Say what to do in each step.',
				link: 'Write a whole address that starts with https://',
				due: 'Write a day, like 2026-12-31.',
				task: 'There is no task with this number.',
				post: 'There is no problem or idea with this number.',
				who: 'Choose who tries it.',
				others: (names: string[]) =>
					`Nobody here is called ${either.format(names)}. They have to sign in once first.`
			},
			changed:
				'Someone else changed it while you were writing. Your text is still here: look at what it says now, then save yours.',
			theirs: 'What it says now',
			failed: 'That didn’t work. Your text is still here: try again in a moment.',
			leave: 'Leave this page? What you wrote is not sent yet.'
		},

		/** On the page of a task or of a post, for the team. */
		of: 'Tests',
		write: 'Write a test',

		/** The activity log. */
		log: {
			'test-made': 'Wrote a test',
			'test-closed': 'Closed a test',
			'test-removed': 'Removed a test'
		},
		/** The bell, and local chat in Second Life. */
		news: {
			asked: () => 'There is something for you to try',
			again: () => 'Its steps changed: can you try again?',
			failed: (by: string) => `${by} answered “Failed”`,
			passed: () => 'All good: everyone passed'
		} satisfies Record<TestNews['what'], (by: string) => string>
	},

	/** What was left to do in It's a Plan: src/routes/tasks/archive. */
	archive: {
		title: 'Archive',
		search: 'Search the archive',
		example: 'Words, or AV-5690',
		all: 'Everything',
		left: (count: number) => `${number.format(count)} left`,
		found: (count: number) => `${number.format(count)} found`,
		empty: 'Nothing is left here',
		emptyHint: 'What was to do on It’s a Plan is done, or did not come yet.',
		done: 'It’s done',
		did: {
			out: (name: string) => `${name} is out of the archive.`,
			back: (name: string) => `${name} is back in the archive.`
		},
		already: 'Someone already took it out.',
		lately: 'Taken out in the last hour',
		written: (ago: string) => `written ${ago}`,
		links: 'Linked to',
		over: (name: string, done: boolean) => `${name}, ${done ? 'done' : 'not in the archive'}`,
		readOnly: (name: string) =>
			`Nothing changes in the archive. To work on this, write a new task that says ${name}.`,
		isDone: (name: string) => `${name} is done`,
		leftAt: (ago: string) => `It left the archive ${ago}.`,
		canUndo: 'You can put it back for an hour.',
		never: (name: string) => `${name} is not in the archive`,
		neverHint: 'It was done before the team moved here, or the number is another one.',
		/** Where a founder brings it: src/routes/settings/archive. */
		bring: {
			title: 'The old task list',
			rowHint: 'Brings the open tasks of It’s a Plan to the archive.',
			open: 'Bring it',
			intro:
				'Brings what is still to do in It’s a Plan to the archive, from the file that the script made. What is done or cancelled there stays behind, and so do names and pictures. Nobody gets news of it, and nothing changes there.',
			noScript: 'This page needs JavaScript: it is your browser that reads the file.',
			choose: 'Choose the file',
			chooseOther: 'Choose another file',
			chooseHint: 'The one the script made. Nothing leaves before you press Bring them.',
			wrong: 'This is not the file of the script. Choose the one it made.',
			found: (count: number) => `${plural(count, 'task', 'tasks')} in this file`,
			start: 'Bring them',
			doing: (done: number, all: number) =>
				`Bringing the tasks: ${number.format(done)} of ${number.format(all)}`,
			came: (count: number) => `${plural(count, 'task', 'tasks')} came.`,
			changed: (count: number) => `${plural(count, 'task', 'tasks')} brought up to date.`,
			nothingNew: 'Nothing new: they were all here.',
			toArchive: 'See the archive'
		},
		log: (name: string) => `Took ${name} out of the archive`
	},

	/** Big pieces of work that group tasks, problems and ideas: src/routes/tasks/epics. */
	epics: {
		add: 'Start a new epic',
		example: 'Name a new epic, then press Enter',
		send: 'Start it',
		none: 'No epic yet',
		noneHint: 'An epic groups the tasks, problems and ideas of one big piece of work.',
		closed: (count: number) => `Closed epics (${number.format(count)})`,
		open: 'Back to the open ones',
		closedTitle: 'Closed epics',
		progress: (done: number, total: number) =>
			total === 0 ? 'Nothing in it yet' : `${number.format(done)} of ${number.format(total)} done`,
		closedOn: (day: string) => `Closed ${day}`,

		edit: 'Change this epic',
		title: 'Title',
		goal: 'Goal',
		goalHint: 'What it changes for people, in a sentence or two.',
		goalExample: 'e.g. Shadows look right everywhere, without slowing anything down.',
		noGoal: 'No goal yet.',
		owner: 'Owner',
		release: 'Target release',
		releaseExample: 'e.g. 1.0',
		noRelease: 'Not said',
		wrong: {
			title: 'It needs a title.',
			goal: (most: number) => `The goal is too long: ${number.format(most)} characters at most.`,
			release: 'Write a version, like 1.0 or 0.9.17.',
			changed: 'Someone else changed it while you were writing. Here is what it says now.'
		},

		left: 'To finish',
		over: 'Done',
		empty: 'Nothing in it yet.',
		emptyHint: 'Look for tasks, problems and ideas, and add them.',
		emptyRead: 'The project manager adds tasks, problems and ideas to it.',
		find: 'Add something to it',
		findHint: 'Search among the open tasks, problems and ideas.',
		findExample: 'e.g. shadows',
		notFound: 'Nothing open says these words.',
		found: (count: number) => `${plural(count, 'thing', 'things')} found`,
		/** Under something that would leave another epic. */
		elsewhere: (epic: string) => `Now in “${epic}”`,
		put: 'Add',
		putThis: (title: string) => `Add “${title}”`,
		takeOut: (title: string) => `Take “${title}” out of the epic`,
		did: {
			put: (title: string) => `“${title}” is in the epic.`,
			out: (title: string) => `“${title}” isn’t in the epic any more.`,
			closed: 'The epic is closed.',
			opened: 'The epic is open again.',
			saved: 'Saved.',
			highlighted: 'It’s highlighted.',
			unhighlighted: 'It isn’t highlighted any more.'
		},

		close: 'Close the epic',
		ask: (count: number) =>
			`Close it with ${plural(count, 'thing', 'things')} still open? ${count === 1 ? 'It stays open and leaves' : 'They stay open and leave'} the epic.`,
		yes: 'Yes, close it',
		reopen: 'Open it again'
	},

	/** The moderation queue. */
	moderation: {
		waiting: (count: number) => `${plural(count, 'post', 'posts')} to check`,
		newAccount: 'New account',
		held: (days: number | null) => {
			if (days === null) return 'It waits because the account is new.';
			const age = days === 0 ? 'less than a day old' : `${plural(days, 'day', 'days')} old`;
			return `It waits because the account is ${age}, with no payment info.`;
		},
		publish: 'Publish',
		publishHint: 'Once it’s published, this person’s next posts won’t wait.',
		reject: 'Reject',
		double: 'Possible duplicate',
		compare: 'Do they say the same?',
		goes: 'Would go',
		stays: 'Would stay',
		merge: (id: number) => `Merge into #${String(id)}`,
		mergeHint: 'The votes, the text and whoever follows come along. You can undo it for 30 days.',
		separate: 'Keep separate',
		closed: 'Closed on GitHub',
		closedHint: 'Nobody was told yet that it won’t be done.',
		doIt: 'Do it after all',
		ready: 'Many residents ask for it',
		readyAsk: 'Will the team do it?',
		notYet: 'Not yet',
		notYetHint: 'It comes back here once as many more residents ask for it.',
		skip: 'Skip',
		skipHint: 'Move it to the end of the line',
		next: (title: string) => `Next: ${title}`,
		clear: 'All clear!',
		clearHint: 'Nothing waits for you.',
		did: {
			publish: (title: string) => `“${title}” is published.`,
			reject: (title: string) => `“${title}” is rejected. Nobody else will see it.`,
			// What came from another board has no author to tell.
			merge: (title: string, other: string, hasAuthor: boolean) =>
				`“${title}” is now part of “${other}”.${hasAuthor ? ' Its author is told.' : ''}`,
			separate: (title: string, other: string) =>
				`“${title}” and “${other}” stay two posts. You won’t be asked again.`,
			'not-yet': (title: string) => `“${title}” waits for more votes.`,
			hide: (title: string, _other: string, hasAuthor: boolean) =>
				`“${title}” is hidden.${hasAuthor ? ' Its author still sees it.' : ''}`,
			keep: (title: string) =>
				`“${title}” stays. You’ll be asked again only if someone else reports it.`,
			'keep-comment': (title: string) =>
				`The comment on “${title}” stays. You’ll be asked again only if someone else reports it.`,
			'hide-comment': (title: string) => `The comment on “${title}” is hidden.`,
			'not-spam': (title: string) => `“${title}” stays. You won’t be asked again.`,
			adult: (title: string) => `The picture of “${title}” is marked 18+.`,
			'not-adult': (title: string) =>
				`The picture of “${title}” stays as it is. You won’t be asked again.`,
			started: (title: string) => `The team will do “${title}”, and its issue is on GitHub.`,
			'opened-again': (title: string) => `The issue of “${title}” is open again on GitHub.`,
			declined: (title: string) =>
				`“${title}” is marked as not planned. Whoever follows it is told why.`
		},
		undone: 'Undone.',
		undo: 'Undo',
		changed: 'Someone else was faster: this one is already decided.'
	},

	/** Members & roles: src/routes/members. */
	members: {
		list: 'Members',
		roles: 'Roles',

		search: 'Find a member',
		example: 'e.g. nova.wren',
		hint: 'Everyone who signed in at least once, the team first.',
		role: 'Role',
		everyone: 'Everyone',
		found: (count: number) => plural(count, 'member', 'members'),
		none: 'Nobody found.',
		noneHint: 'Check the name and the role. People are here once they signed in.',
		you: 'you',
		posts: (count: number) => plural(count, 'post', 'posts'),
		roleOf: (name: string) => `Role of ${name}`,
		locked: 'A founder’s role can’t be changed here.',
		save: 'Save',
		given: (name: string, role: string) => `${name} now has the role “${role}”.`,
		undo: 'Undo',
		undone: 'Undone.',
		askFounder: (name: string) =>
			`Make ${name} a founder? They can then do everything, and you can’t take it back here.`,
		yesFounder: 'Yes, make a founder',
		gone: 'This account doesn’t exist any more.',

		intro: 'What each role of the team can do. A founder can do everything, always.',
		see: 'See them',
		nobody: 'Nobody has this role yet.',
		groups: {
			moderating: 'Moderating',
			posts: 'Posts',
			tasks: 'Tasks',
			tests: 'Tests',
			planning: 'Planning',
			viewer: 'The viewer',
			agents: 'Agents',
			site: 'The website'
		},
		rights: {
			moderation: {
				title: 'Moderation queue',
				hint: 'Publish or reject the posts that wait, and hide what has no place here.'
			},
			'merge-duplicates': {
				title: 'Merge duplicates',
				hint: 'Put two posts that say the same together, or keep them separate.'
			},
			requests: {
				title: 'Private requests',
				hint: 'Read what residents write to the team, and answer them.'
			},
			'change-posts': {
				title: 'Change the status of a post',
				hint: 'Say how far it is: “Looking into it”, “Being fixed”, “Fixed”. And give it labels.'
			},
			'labels-and-epics': {
				title: 'Edit the list of labels',
				hint: 'Add a label that every post can have, or remove one.'
			},
			'approve-posts': {
				title: 'Decide about a post',
				hint: 'Say that the team will do it, or that it’s not planned.'
			},
			'link-github': {
				title: 'Link posts to GitHub',
				hint: 'Tie a post to an issue that is already there.'
			},
			assign: {
				title: 'Give work to others',
				hint: 'Say who works on something, and highlight what matters most.'
			},
			tasks: {
				title: 'Manage tasks',
				hint: 'Write the team’s tasks, change them, move them, and read the epics.'
			},
			'task-priority': {
				title: 'Set the priority of a task',
				hint: 'Say how much it matters, from low to urgent.'
			},
			epics: {
				title: 'Manage epics',
				hint: 'Start an epic, choose what is in it, and close it.'
			},
			'test-bench': {
				title: 'Open the Test bench',
				hint: 'See every test, and what everyone answered.'
			},
			'create-tests': {
				title: 'Write tests',
				hint: 'Say what to try in the viewer, choose who tries it, and close it.'
			},
			calendar: {
				title: 'Team calendar',
				hint: 'See the calendar and add events to it. Everyone changes their own.'
			},
			releases: {
				title: 'Releases',
				hint: 'See the next release, and what goes in it.'
			},
			crashes: {
				title: 'Crashes',
				hint: 'Read the reports that Aurora sends after a crash, and say where each one stands.'
			},
			'write-api': {
				title: 'Let an agent write',
				hint: 'With a token that writes, their AI agents can comment, take and move tasks, change statuses and take finished tasks out of the archive, in their name.'
			},
			blog: {
				title: 'Blog & News',
				hint: 'Write the blog and the news of Aurora’s website, and publish them.'
			}
		} satisfies Record<Switched, { title: string; hint: string }>,
		needs: (right: string) => `Switch on “${right}” first.`
	},

	/** The founders' settings: src/routes/settings. */
	settings: {
		general: 'General',
		activity: 'Activity log',
		intro: 'For the whole hub. A change counts at once, and is kept in the activity log.',

		posts: 'Posts',
		values: {
			'read-only': {
				title: 'Maintenance: read-only for residents',
				hint: 'Residents and visitors see everything, but can’t post, vote, comment or write to the team. A line on top of every page says so. Testers and the team go on.',
				choice: (on: number): string => (on ? 'On' : 'Off')
			},
			'hold-days': {
				title: 'New accounts wait',
				hint: 'A moderator checks their first posts. Only accounts with no payment info.',
				choice: (days: number) =>
					days === 0 ? 'Never' : `Under ${plural(days, 'day', 'days')} old`
			},
			'most-waiting': {
				title: 'Posts that wait together',
				hint: 'How many a new account can have before the first one is published.',
				choice: (count: number) => plural(count, 'post', 'posts')
			},
			'posts-an-hour': {
				title: 'Posts in an hour',
				hint: 'How many one person can write. Moderators have no limit.',
				choice: (count: number) => plural(count, 'post', 'posts')
			},
			'votes-ready': {
				title: 'Votes to ask the team',
				hint: 'From then on, the moderation queue asks whether the team will do it.',
				choice: (count: number) => plural(count, 'vote', 'votes')
			},
			'ai-dollars': {
				title: 'Most to spend on AI in a month',
				hint: 'Past that, the hub does without it until the next month.',
				choice: (most: number) => dollars.format(most)
			},
			'crash-months': {
				title: 'Keep crash reports',
				hint: 'Then each report is deleted. The number of crashes stays.',
				choice: (months: number) => plural(months, 'month', 'months')
			}
		} satisfies Record<SettingName, SettingTexts>,
		freeze: {
			title: 'Bugfix freeze',
			hint: 'While it’s on, only some things get an issue on GitHub. Founders can still start anything.',
			off: 'Off',
			on: 'No end date',
			until: (day: Date) => `Until ${weekday(day)}`,
			labels: 'What goes on during a freeze',
			labelsHint: 'Posts, tasks and epics with one of these labels. One at least.',
			everyWeek: 'Freeze before each release',
			everyWeekHint:
				'It starts by itself with the release candidate, seven days before a release of the calendar, and ends with it.'
		},
		save: 'Save',
		saved: 'Saved.',
		undo: 'Undo',
		undone: 'Undone.',

		around: 'Connections',

		github: {
			title: 'GitHub',
			hint: 'Where the team works on Aurora. The hub follows its project there.',
			connect: 'Connect GitHub',
			choose: 'Choose the project',
			noProject: 'Almost done: choose the project',
			unreachable: 'This server can’t reach GitHub yet',
			connected: (project: string) => `Connected to ${project}`,
			silent: 'Not answering',
			disconnect: 'Disconnect',
			ask: 'Disconnect GitHub? The hub stops following the project. Nothing changes on GitHub.',
			yes: 'Yes, disconnect',
			gone: 'Disconnected. The app stays on GitHub until you delete it there.',
			failed: 'It didn’t work. Try again.',
			several: 'Choose only one project, then come back.'
		},

		ai: {
			title: 'AI',
			hint: 'It finds posts that say the same thing in other words, points out possible spam and pictures for adults, puts posts in English for the team, and names the crashes. It only suggests: people decide.',
			key: 'Key of the team’s Anthropic account',
			keyHint: 'It is kept locked on this server. Nobody can read it here again.',
			connect: 'Connect',
			unreachable: 'This server can’t reach the AI yet',
			connected: (end: string) => `Connected, with the key that ends in ${end}`,
			spent: (spent: number, most: number) =>
				`${dollars.format(spent)} of ${dollars.format(most)} spent this month`,
			trouble: {
				key: 'Anthropic refuses the key: disconnect, then connect with a new one',
				credit: 'Nothing is left on the Anthropic account: add credits there',
				silent: 'Not answering',
				spent: 'Paused until next month: the limit is reached'
			},
			came: {
				connected: 'The AI is connected.',
				key: 'Anthropic refuses this key. Check that you copied all of it.',
				credit: 'Nothing is left on this Anthropic account. Add credits there, then try again.',
				silent: 'Anthropic didn’t answer. Try again.',
				disconnected: 'The AI is disconnected.'
			},
			disconnect: 'Disconnect',
			ask: 'Disconnect the AI? Similar posts are then found by their words only.',
			yes: 'Yes, disconnect'
		},
		/** The posts of an import, that the AI compares once. */
		imported: {
			title: 'Posts from before the hub',
			hint: 'The AI compares each of them with all the other posts. Two that say the same thing go to the moderation queue, where people decide.',
			left: (count: number) =>
				count === 1 ? 'One is not compared yet.' : `${number.format(count)} are not compared yet.`,
			/** In dollars: about what it costs, and what is left of the limit. */
			cost: (about: number, rest: number) =>
				`It costs ${about > 1 ? 'about' : 'less than'} ${dollars.format(about)}, and ${dollars.format(rest)} is left this month.`,
			waits: 'At the limit, it waits, then goes on the next month.',
			start: 'Look for duplicates',
			ask: (count: number, about: number) =>
				`Compare ${plural(count, 'post', 'posts')} for ${about > 1 ? 'about' : 'less than'} ${dollars.format(about)}?`,
			yes: 'Yes, start',
			started: 'It started. It goes on when you leave this page.',
			done: (done: number, all: number) =>
				`${number.format(done)} of ${number.format(all)} compared`,
			atLimit:
				'It waits: the limit of the month is reached. It goes on next month, or once you raise the limit.',
			silent: 'It waits until the AI answers again.',
			stop: 'Stop',
			stopped: 'It stopped. What is compared already is kept.',
			over: 'All of them are compared.',
			pairs: (count: number) =>
				count === 0 ? 'No duplicates found.' : `${plural(count, 'pair', 'pairs')} proposed.`,
			see: 'Open the queue'
		},

		object: {
			title: 'Login object',
			hint: 'It says the sign-in codes and the news in local chat. Without it, nobody can sign in.',
			here: 'Online',
			away: 'Not answering',
			last: (ago: string) => `Last heard: ${ago}`,
			test: 'Send me a test',
			sent: 'Sent. Look at your local chat in Second Life.',
			silent: 'It didn’t answer. Look at the object in Second Life: it may need a restart.',
			message: 'Aurora Hub: it works! This is only a test.'
		},
		backups: {
			title: 'Backups',
			hint: 'Every night, the server copies all that the hub has, and sends a locked copy to another place.',
			is: {
				none: 'None yet',
				'here-only': 'On this server only',
				safe: 'Up to date',
				stuck: 'No longer leaving the server',
				stopped: 'Stopped'
			},
			last: (ago: string) => `Last one: ${ago}`,
			/** On top of every page, for the founders. */
			strip: {
				stuck: (ago: string) =>
					`The backups of the hub no longer leave the server. The last one that did: ${ago}.`,
				stopped: (ago: string) => `The backups of the hub stopped. Last one: ${ago}.`
			}
		},

		log: {
			empty: 'Nothing happened yet.',
			emptyHint: 'What the team does with posts, and what founders change, shows up here.',
			deleted: 'Deleted account',
			undone: 'Undone since',
			status: (status: string) => `Status: ${status}`,
			update: 'Posted an update',
			publish: 'Published a post',
			reject: 'Rejected a post',
			'not-yet': 'Said “Not yet” about a post',
			hide: 'Hid a post',
			'hide-comment': 'Hid a comment',
			keep: 'Said that a post can stay',
			'keep-comment': 'Said that a comment can stay',
			'not-spam': 'Said that a post is not spam',
			adult: 'Marked a picture 18+',
			'not-adult': 'Said that a picture is not for adults',
			'show-comment': 'Showed a comment again',
			merge: (other: string) => `Merged into “${other}”`,
			separate: (other: string) => `Kept separate from “${other}”`,
			role: (name: string, before: string, after: string) =>
				`Role of ${name}: ${before} → ${after}`,
			photo: (name: string) => `Removed the photo of ${name}`,
			blocked: (name: string, until: string | null) =>
				`Blocked ${name}${until ? ` until ${until}` : ''}`,
			unblocked: (name: string) => `Unblocked ${name}`,
			right: (role: string, right: string, has: boolean) =>
				`${role}: “${right}” switched ${has ? 'on' : 'off'}`,
			setting: (title: string, before: string, after: string) => `${title}: ${before} → ${after}`,
			issue: (number: number | null, made: boolean, anyway: boolean) =>
				`${made ? 'Created' : 'Linked'} the GitHub issue${number ? ` #${String(number)}` : ''}${anyway ? ' in spite of the bugfix freeze' : ''}`,
			github: (project: string, connected: boolean) =>
				`${connected ? 'Connected' : 'Disconnected'} GitHub: ${project}`,
			ai: (connected: boolean) => `${connected ? 'Connected' : 'Disconnected'} the AI`,
			release: (before: Date | null, after: Date | null, many: boolean) => {
				if (!before) return `Planned ${many ? 'releases from' : 'the release of'} ${hourOf(after)}`;
				if (!after)
					return `Removed ${many ? 'the releases from' : 'the release of'} ${hourOf(before)}`;
				if (before.getTime() === after.getTime()) {
					return `Changed how often a release comes, from ${hourOf(after)}`;
				}
				return `Moved ${many ? 'the releases' : 'a release'}: ${hourOf(before)} → ${hourOf(after)}`;
			},
			freeze: (on: boolean, until: Date | null) => {
				if (!on) return 'Ended the bugfix freeze';
				return `Turned on the bugfix freeze${until ? ` until ${weekday(until)}` : ''}`;
			},
			freezeEveryWeek: (on: boolean) =>
				`The bugfix freeze starts by itself before each release: ${on ? 'on' : 'off'}`,
			/** Who did it, when it goes by itself. */
			hub: 'The hub',
			label: {
				added: (label) => `Added the label “${label}”`,
				removed: (label) => `Removed the label “${label}”`,
				allowed: (label) => `“${label}” goes on during a bugfix freeze`,
				stopped: (label) => `“${label}” waits during a bugfix freeze`
			} satisfies Record<LabelChange, (label: string) => string>
		}
	},

	/** What the boards before the hub had: src/routes/settings/import. */
	importing: {
		title: 'Import',
		/** The way there, in the settings. */
		row: 'Fider and GitHub',
		rowHint: 'Brings here what people wrote there before the hub.',
		open: 'Import',
		intro:
			'Brings here what people wrote on Fider and on GitHub: the posts, their comments and their pictures. The articles of the former site go to the blog. Nobody gets news of it, and nothing changes on GitHub.',
		hubOpen: 'Not while the hub is open',
		hubOpenText:
			'An import needs a maintenance, so that nobody writes in the middle of it. Turn on the read-only mode first, then come back.',
		toSwitch: 'Go to the switch',
		noScript: 'This page needs JavaScript: it is your browser that reads the folder.',

		choose: 'Choose the folder',
		chooseOther: 'Choose another folder',
		chooseHint:
			'The one the script made, with posts.json in it. Your browser may speak of sending it: nothing leaves before you press Import.',
		reading: 'Reading the folder…',
		wrong: {
			none: 'There is no posts.json in this folder. Choose the one the script made.',
			unreadable: 'posts.json can’t be read. Make the folder again with the script, then choose it.'
		},
		found: 'In this folder',
		ideas: 'Ideas',
		problems: 'Problems',
		comments: 'Comments',
		articles: 'Articles for the blog',
		pictures: 'Pictures',
		here: (count: number, all: boolean) =>
			all
				? 'All these posts are on the hub already. Only what changed since will follow.'
				: `${plural(count, 'post is', 'posts are')} on the hub already. Only what changed there since will follow.`,
		noLink: (project: string) =>
			`The hub isn’t connected to ${project} on GitHub: the posts from there come without the link to their issue.`,
		start: 'Import',

		doing: {
			posts: (done: number, all: number) =>
				`Importing the posts: ${number.format(done)} of ${number.format(all)}`,
			pictures: (done: number, all: number) =>
				`Importing the pictures: ${number.format(done)} of ${number.format(all)}`
		},
		again: 'The hub doesn’t answer. Trying again…',
		stop: 'Stop',
		stopping: 'Stopping…',
		stopped: 'Stopped. What came so far is kept.',
		silent: 'The hub doesn’t answer any more. What came so far is kept: go on in a moment.',
		goOn: 'Go on',
		canLeave: 'If you close this page, choose the same folder again later: it goes on from there.',
		bar: 'How far the import is',

		done: 'The import is done.',
		nothingNew: 'Everything in this folder was here already.',
		added: (count: number) => `${plural(count, 'post', 'posts')} added`,
		changed: (count: number) => `${plural(count, 'post', 'posts')} brought up to date`,
		addedArticles: (count: number) => `${plural(count, 'article', 'articles')} added to the blog`,
		toBlog: 'See the blog',
		addedPictures: (count: number) => `${plural(count, 'picture', 'pictures')} added`,
		failed: (count: number) => `${plural(count, 'thing', 'things')} can’t come`,
		sources: { fider: 'Fider', github: 'GitHub' } satisfies Record<Source, string>,
		article: (slug: string) => `The article ${slug}`,
		noName: 'One without a number',
		/** One that did not come: "Fider #1229, a picture". */
		pictureOf: (name: string) => `${name}, a picture`,
		why: {
			unreadable: 'something in it isn’t as it should be',
			'no-reason': 'not planned, but no reason is given',
			long: 'too long',
			date: 'its date can’t be right',
			pictures: 'too many pictures',
			failed: 'the hub couldn’t keep it',
			missing: 'its file isn’t in the folder',
			'no-picture': 'not a picture the hub can read'
		} satisfies Record<NotBrought | 'missing' | 'no-picture', string>,

		back: 'Start again',
		backHint: 'Removes the imported posts, to import them again. The articles of the blog stay.',
		noneLeft: 'Nothing imported is left to remove.',
		stay: (count: number) =>
			`${plural(count, 'imported post stays', 'imported posts stay')}: someone got something they wrote back, or voted, wrote, decided or worked on ${count === 1 ? 'it' : 'them'} here since.`,
		remove: 'Remove what was imported',
		ask: (count: number) =>
			`Remove ${plural(count, 'post', 'posts')}, with all the comments and pictures on ${count === 1 ? 'it' : 'them'}? This can’t be undone. Nothing changes on GitHub.`,
		yes: 'Yes, remove them',
		cancel: 'Cancel',
		removing: (done: number, all: number) =>
			`Removing: ${number.format(done)} of ${number.format(all)}`,
		removed: (count: number) => `${plural(count, 'post', 'posts')} removed.`,

		/** In the activity log. */
		log: {
			brought: (added: number, changed: number) => {
				if (added === 0)
					return `Brought ${plural(changed, 'imported post', 'imported posts')} up to date`;
				const more = changed ? `, and brought ${number.format(changed)} up to date` : '';
				return `Imported ${plural(added, 'post', 'posts')}${more}`;
			},
			archived: (added: number, changed: number) => {
				if (added === 0)
					return `Brought ${plural(changed, 'task', 'tasks')} of the archive up to date`;
				const more = changed ? `, and brought ${number.format(changed)} up to date` : '';
				return `Brought ${plural(added, 'task', 'tasks')} of It’s a Plan to the archive${more}`;
			},
			articles: (count: number) =>
				`Imported ${plural(count, 'article', 'articles')} of the former site`,
			'taken-back': (count: number) => `Removed ${plural(count, 'imported post', 'imported posts')}`
		},

		/** An old address that leads nowhere. */
		lost: (name: string) => `${name} isn’t on the hub.`,
		lostText:
			'It didn’t come here with the others, or the team hid it. Try a search: someone may have written the same thing.'
	},

	/** Report a problem or suggest an idea: src/routes/post. */
	posting: {
		step: (step: number) => `Step ${String(step)} of 2`,
		kind: 'What is it?',
		kinds: { problem: 'Report a problem', idea: 'Suggest an idea' },
		name: 'Describe it in a few words',
		nameHint: 'One sentence is enough. You can say more in the next step.',
		nameExample: {
			problem: 'e.g. Inventory freezes when I open a big folder',
			idea: 'e.g. Show a small picture next to each outfit'
		},
		nameEmpty: 'Write a few words first, so we can look for posts like yours.',
		similar: 'Is it one of these?',
		similarHint: {
			problem: 'If yours is here, press its arrow to say “Me too”. No need to post it again.',
			idea: 'If yours is here, press its arrow to say “I want this”. No need to post it again.'
		},
		similarFound: (count: number) =>
			`${plural(count, 'post looks', 'posts look')} like yours, under the title.`,
		very: 'Very similar',
		maybe: 'Maybe related',
		looking: 'Looking for the same thing in other words…',
		byAi: 'Suggested by AI',
		shared: (words: string[]) => `Both say ${list.format(words.map((word) => `“${word}”`))}`,
		counted: 'Thanks! Your vote is counted. No need to post it again.',
		next: 'Next',
		noneOfThese: 'None of these: go on',
		anyway: 'Post mine anyway',
		ask: 'Before you go on: is it this one?',
		askLast: 'Before we post it: is it the same as this one?',
		askLastHint: 'If you say yes, what you wrote is added there as a comment.',
		yes: 'Yes, add my vote there',
		/** For a post that already has their vote. */
		yesAgain: 'Yes, add my details there',
		no: 'No, mine is different',

		details: 'Tell us more',
		change: 'Change the title',
		body: { problem: 'What happened?', idea: 'Describe your idea' },
		bodyHint: {
			problem: 'What did you do, and what did you see?',
			idea: 'What would you like to be able to do?'
		},
		bodyExample: {
			problem: 'e.g. I opened my Objects folder and the viewer stopped answering for 5 seconds.',
			idea: 'e.g. In the Appearance window, each saved outfit would have its picture.'
		},
		optional: '(optional)',
		steps: 'How can we see it too?',
		stepsHint: 'Short steps, one per line.',
		stepsExample: '1. Open the inventory\n2. Open a folder with a few thousand items',
		viewer: 'Your Aurora version',
		viewerHint:
			'In Aurora: Help › About Aurora Viewer › Copy, then paste it here. We keep the version and your computer, never where you are.',
		viewerExample: 'e.g. Aurora Viewer 0.9.16',
		why: 'Why would it help you?',
		whyExample: 'e.g. I have two hundred outfits, and the names alone don’t help.',
		back: 'Back',
		send: { problem: 'Post my problem', idea: 'Post my idea' },
		sending: 'Posting…',
		empty: { problem: 'Tell us what happened first.', idea: 'Describe your idea first.' },
		tooMany: (minutes: number) =>
			`That’s a lot of posts in a short time. Try again in ${plural(minutes, 'minute', 'minutes')}.`,
		signedOut: 'You are signed out. Sign in again in another tab, then come back here and post.',
		leave: 'Leave this page? What you wrote is not posted yet.',
		/** For a new account, whose first posts wait. */
		full: {
			title: 'The team is reading your first posts',
			text: 'Your account is new, and your posts still wait for a check. You can write more once one of them is published.'
		},
		after: {
			title: 'What happens next',
			held: 'The team reads it first, because your account is new.',
			problem: [
				'Everyone can read it, and say “Me too”.',
				'The team looks into it.',
				'We tell you when it’s fixed.'
			],
			idea: [
				'Everyone can read it, and say “I want this”.',
				'The team looks into it.',
				'We tell you when it’s ready.'
			]
		}
	},

	/** The box where people write: src/lib/writing/Editor.svelte. */
	editor: {
		tools: 'Formatting',
		ctrl: 'Ctrl',
		shift: 'Shift',
		bold: 'Bold',
		italic: 'Italic',
		strike: 'Strikethrough',
		link: 'Link',
		bullets: 'List',
		numbers: 'Numbered list',
		quote: 'Quote',
		code: 'Code',
		picture: 'Add pictures',
		linkAddress: 'Address of the link',
		linkExample: 'https://…',
		linkAdd: 'Add the link',
		linkRemove: 'Remove the link',
		linkWrong: 'This is not a web address.',
		close: 'Close',
		paste: 'Paste or drop pictures here too.',
		drop: 'Drop the pictures to add them',
		pictures: 'Your pictures',
		pictureAt: (place: number) => `Picture ${String(place)}`,
		removePicture: (place: number) => `Remove picture ${String(place)}`,
		adult: 'Adult content',
		adultHint: 'Readers see it blurred until they press “Show”.',
		adultAll: 'These pictures have adult content',
		tooManyPictures: (most: number) => `${number.format(most)} pictures at most.`,
		wrongPicture: (name: string) =>
			`We can’t read “${name}”. Try a PNG or JPEG picture of less than 4 MB.`,
		still: 'A moving picture becomes a still one here.',
		/** Only in an article. */
		heading: 'Heading',
		subheading: 'Smaller heading',
		describe: 'What the picture shows, for people who can’t see it',
		remove: 'Remove',
		adding: 'Adding the picture…'
	},

	/** Pictures, where they are read: src/lib/components/Pictures.svelte. */
	pictures: {
		alt: (place: number, count: number) => `Picture ${String(place)} of ${String(count)}`,
		open: (place: number, count: number) =>
			`Open picture ${String(place)} of ${String(count)} in full`,
		adult: 'Adult content',
		show: 'Show',
		hide: 'Hide',
		close: 'Close',
		previous: 'Previous picture',
		next: 'Next picture'
	},

	/** The page where someone changes their own post. */
	correcting: {
		title: 'Correct what you wrote',
		hint: (status: string) =>
			`You can, as long as its status is “${status}”. Everyone sees that it was edited.`,
		name: 'Title',
		nameEmpty: 'Write a title first.',
		late: 'It can’t be changed any more: the team has taken it up. Say what is right in a comment.',
		tooMany: (minutes: number) =>
			`That’s a lot of changes in a short time. Try again in ${plural(minutes, 'minute', 'minutes')}.`,
		signedOut: 'You are signed out. Sign in again in another tab, then come back here and save.',
		leave: 'Leave this page? Your changes are not saved yet.'
	},

	/** Who signs what was written before the hub, on the boards it replaces. */
	brought: { team: 'The team', fider: 'From Fider', github: 'From GitHub' },

	comments: {
		title: 'Comments',
		none: 'No comments yet.',
		older: 'Show older comments',
		team: 'Aurora team',
		deleted: 'Deleted account',
		edited: 'edited',
		add: 'Add a comment',
		hint: {
			problem:
				'Does it happen to you too? Say what is different for you: your computer, the place, the time.',
			idea: 'How would you use it? A short example helps the team.'
		},
		send: 'Comment',
		sending: 'Sending…',
		posted: 'Thanks! Your comment is posted.',
		signIn: 'Sign in to comment',
		edit: 'Edit your comment',
		save: 'Save',
		saving: 'Saving…',
		cancel: 'Cancel',
		saved: 'Your comment is changed.',
		remove: 'Remove your comment',
		removed: 'You removed this comment.',
		undo: 'Undo',
		empty: 'Write something first.',
		long: (most: number) => `That’s too long: ${number.format(most)} characters at most.`,
		tooMany: (minutes: number) =>
			`That’s a lot of comments in a short time. Try again in ${plural(minutes, 'minute', 'minutes')}.`,
		gone: 'This comment is not there any more.',
		failed: 'That didn’t work. Your text is still here: try again in a moment.'
	},

	questions: {
		title: 'Question from the team',
		answer: 'Answer',
		signIn: 'Sign in to answer',
		label: 'Your answer to the team',
		answered: 'Thanks! Your answer is posted.',
		helps: 'This helps',
		helped: 'Helped the team',
		notAfterAll: 'Undo “This helps”',
		answeredBy: (name: string | null) => `answered by ${name ?? 'a deleted account'}`,
		answers: (count: number) => plural(count, 'answer', 'answers')
	},

	/** What a moderator takes away from everyone: a post, a comment, a photo. */
	hiding: {
		post: 'Hide this post',
		askPost:
			'Hide this post? Only its author and the moderators will still see it. You can publish it again later.',
		publish: 'Publish it',
		comment: 'Hide this comment',
		askComment: 'Hide this comment? Only its author and the team will still see it.',
		yes: 'Hide it',
		// Beside a comment, when that person sent one.
		photo: 'Remove their photo',
		photoHint: 'You can’t undo this. They can send another one.',
		// In place of a comment, for the moderators, then on it, for its author.
		hidden: 'Hidden by the team',
		mine: 'Only you and the team see this comment.',
		showAgain: 'Show it again',
		did: {
			hidden: 'The comment is hidden.',
			shown: 'Everyone sees the comment again.',
			'photo-removed': 'Their photo is removed.'
		}
	},

	/** What someone tells the moderators about a post or a comment, and the same in their queue. */
	reporting: {
		post: 'Report this post to the moderators',
		comment: 'Report this comment to the moderators',
		ask: 'What is wrong with it?',
		faults: {
			rude: 'Insulting or hurtful',
			spam: 'Advertising or spam',
			private: 'Someone’s private details',
			adult: 'Adult content',
			other: 'Something else'
		},
		words: 'Anything to add?',
		who: 'Only the moderators read what you send. Whoever wrote this is not told.',
		send: 'Send',
		// In place of the question, for whoever sent it: nobody looked at it yet, or somebody did. A
		// problem is "reported by" its author, so these say it with other words.
		waits: 'You told the moderators about this. One of them will look at it.',
		kept: 'You told the moderators about this. They have looked at it.',
		wrong: {
			fault: 'Choose what is wrong first.',
			words: 'Say in a few words what is wrong.',
			failed: 'That didn’t work. Try again in a moment.',
			tooMany: (minutes: number) =>
				`That’s a lot of reports in a short time. Try again in ${plural(minutes, 'minute', 'minutes')}.`
		},
		// In the queue.
		on: (title: string) => `A comment on “${title}”`,
		by: (count: number) =>
			count === 1
				? 'Someone says that it isn’t right'
				: `${number.format(count)} people say that it isn’t right`,
		/** For all its pictures at once. */
		mark: { one: 'Mark it 18+', several: 'Mark it 18+' },
		hint: 'Whoever wrote it never knows that someone told you.'
	},

	/** Someone who only reads for a while: what they are told, then the page of the moderators. */
	blocks: {
		title: 'You can only read',
		// On top of every page of theirs.
		strip: (until: string | null, why: string) =>
			`A moderator blocked you${until ? ` until ${until}` : ''}: you can read, but not write. ${why}`,
		why: (fault: string, words: string | null) => (words ? `${fault}: ${words}` : `${fault}.`),
		/** On something they pressed or sent. */
		stopped: 'A moderator blocked you. You can read, but not write.',
		people: 'Blocked people',
		intro: 'They can read, but not write. They can still contact the team in private.',
		count: (count: number) => plural(count, 'blocked person', 'blocked people'),
		block: (name: string) => `Block ${name}`,
		ask: (name: string) => `Block ${name}?`,
		reason: 'Why?',
		words: 'A few words for them',
		wordsHint: 'They read this, the reason and until when on top of every page.',
		days: 'For how long?',
		length: (days: number) =>
			days === 0 ? 'Until a moderator unblocks them' : plural(days, 'day', 'days'),
		already: (name: string) => `${name} is already blocked.`,
		until: (day: string | null) => (day ? `Until ${day}` : 'Until a moderator unblocks them'),
		by: (name: string | null, ago: string) => `Blocked by ${name ?? 'a deleted account'} ${ago}`,
		unblock: 'Unblock',
		unblockOne: (name: string) => `Unblock ${name}`,
		none: 'Nobody is blocked',
		noneHint: 'You can block someone from a post or a comment of theirs that is hidden.',
		/** On the page of the members. */
		member: (day: string | null) => (day ? `Blocked until ${day}` : 'Blocked'),
		did: {
			blocked: (name: string, day: string | null) =>
				day ? `${name} is blocked until ${day}.` : `${name} is blocked.`,
			unblocked: (name: string) => `${name} can write again.`,
			again: (name: string) => `${name} is still blocked.`
		},
		wrong: {
			fault: 'Choose why first.',
			words: 'Say in a few words why.',
			late: 'This changed in the meantime. The list is up to date now.',
			gone: 'This person can’t be blocked. They may have deleted their account, or be on the team.'
		}
	},

	/** What the AI saw in a post, for the team: the queue, and the post in English. */
	looks: {
		spam: 'May be spam',
		spamHint: 'Once hidden, only its author and the moderators still see it.',
		adult: 'A picture may be for adults',
		mark: 'Mark it 18+',
		markHint: 'Readers will see it blurred until they press “Show”.',
		fine: 'It’s fine',
		english: 'Read it in English',
		translated: 'Translated by AI',
		original: 'Read the original'
	},

	/** The notifications, in the header. */
	bell: {
		title: 'Notifications',
		button: (unread: number) =>
			unread === 0 ? 'Notifications' : `Notifications, ${number.format(unread)} unread`,
		readAll: 'Mark all as read',
		allRead: 'All marked as read.',
		undo: 'Undo',
		fresh: 'New',
		earlier: 'Earlier',
		none: 'You’re up to date.',
		noneHint:
			'News of the posts you follow, voted for or wrote comes here, and the answers of the team.',
		all: 'See all you follow',
		/** What just came shows for a few seconds. */
		popup: {
			close: 'Close',
			more: (count: number) => `${number.format(count)} more in the bell`
		},
		news: (kind: Kind, news: News): string => {
			switch (news.what) {
				case 'rejected':
					return 'The team didn’t publish it';
				case 'hidden':
					return 'The team hid it';
				case 'assigned':
					return 'Assigned to you';
				case 'highlighted':
					return news.why ? `Highlighted: ${news.why}` : 'Highlighted';
				case 'question':
					return 'The team has a question';
				case 'beta':
					return en.progress.marks(kind, 'beta');
				case 'merged':
					return `“${news.title}” is now part of this one`;
				case 'published':
					return 'Everyone can see it now';
				case 'helped':
					return 'Your answer helped the team';
				case 'update':
					return news.text;
				case 'answer':
					return news.more === 0
						? `${news.by ?? 'Someone'} answered your question`
						: `${news.by ?? 'Someone'} and ${plural(news.more, 'other', 'others')} answered your question`;
				case 'status':
					switch (news.status) {
						case 'declined':
							return `Not planned: ${news.why ?? ''}`;
						case 'working':
							return kind === 'problem' ? 'Now being fixed' : 'Now being built';
						case 'released':
							return `${en.status(kind, 'released', news.releasedIn)}: update to get it`;
						default:
							return en.progress.reached(kind, news.status, null);
					}
			}
		}
	},

	/** The same news in local chat, in Second Life: src/lib/server/chat-news.ts. */
	chat: {
		news: 'News from the hub',
		post: (title: string) => `“${title}”:`,
		more: (count: number) => `And ${number.format(count)} more, in the bell of the hub.`,
		stop: 'To stop these messages:'
	},

	/** A status in a few words. `version` is there once the post is released. */
	status: (kind: Kind, status: Status, version: string | null): string => {
		const problem = kind === 'problem';
		switch (status) {
			case 'new':
				return 'New';
			case 'review':
				return 'Looking into it';
			case 'planned':
				return 'Planned';
			case 'working':
				return problem ? 'Being fixed' : 'Being built';
			case 'fixed':
				return problem ? 'Fixed · next release' : 'Built · next release';
			case 'released':
				if (!version) return problem ? 'Fixed' : 'Available';
				return problem ? `Fixed in ${version}` : `Available in ${version}`;
			case 'declined':
				return 'Not planned';
		}
	},

	/** Someone's own pages: src/routes/profile. */
	profile: {
		label: 'Your profile',
		hello: (name: string) => `Hi, ${name}`,
		since: (then: Date) => `on the hub since ${month(then)}`,
		posts: 'My posts',
		following: 'Following',
		settings: 'Settings',
		cancel: 'Cancel',

		noPosts: 'You haven’t posted yet.',
		noPostsHint: 'Your problems and ideas show up here, with how they’re going.',
		noFollowing: 'You don’t follow anything yet.',
		noFollowingHint:
			'Vote for a post, or press its star. It shows up here, and we tell you when it changes.',
		seePosts: 'See the problems',

		pictures: 'Pictures',
		photo: {
			title: 'Your photo',
			hint: 'Next to your name, for everyone. No adult content.',
			upload: 'Upload a picture',
			sending: 'Sending…',
			send: 'Send',
			remove: 'Remove',
			updated: 'Your photo is updated.',
			removed: 'Your photo is removed.',
			isBack: 'Your photo is as it was.',
			undo: 'Undo',
			gone: 'It’s too late to undo that.',
			tooMany: (minutes: number) =>
				`That’s a lot of pictures in a short time. Try again in ${plural(minutes, 'minute', 'minutes')}.`
		},
		adult: {
			title: 'Show adult pictures',
			hint: 'Otherwise they stay blurred until you ask to see them.'
		},

		news: 'News',
		chatNews: {
			title: 'Messages in Second Life',
			hint: 'In your local chat, when a post you follow changes or the team answers you. One an hour at most.'
		},

		github: {
			section: 'GitHub',
			title: 'Your account there',
			hint: 'Follow your pull requests on the hub, and ask for a review. Only the team sees which account is yours.',
			holds: 'The posts you work on are assigned to it too.',
			reviews: 'Your reviews go there in your name.',
			written:
				'What you wrote there before the hub gets your name here. It is public there too, so people could guess your account.',
			link: 'Link it',
			unlink: 'Unlink',
			linked: 'Your GitHub account is linked.',
			unlinked: 'Your GitHub account is no longer linked.',
			taken: 'That GitHub account is already linked to someone else here.',
			failed: 'It didn’t work. Try again in a moment.'
		},

		devices: {
			title: 'Where you’re signed in',
			hint: 'Don’t know one of these? Sign it out.',
			name: ({ device, browser, system }: DeviceName): string => {
				if (browser && system) return `${browser} on ${system}`;
				if (system) return `A browser on ${system}`;
				if (browser) return browser;
				return { computer: 'A computer', phone: 'A phone', tablet: 'A tablet' }[
					device ?? 'computer'
				];
			},
			country: countryIn('en'),
			here: 'This device',
			now: 'Active now',
			used: usedIn(agoIn('en', 'just now'), 'in the last hour'),
			signedOut: (name: string) => `Signed out: ${name}.`,
			showAll: (count: number) => `Show all ${number.format(count)}`,
			others: 'Sign out everywhere else',
			askOthers: (count: number) =>
				`Sign out of ${plural(count, 'other device', 'other devices')}?`,
			signedOutOthers: 'Signed out everywhere else.'
		},

		account: 'Your data',
		data: {
			title: 'A copy for you',
			hint: 'Your posts, comments, private requests, votes and settings, in one file.',
			download: 'Download'
		},
		delete: {
			title: 'Your hub account',
			hint: 'Without it, your votes, follows and private requests go. Your posts and comments stay, without your name.',
			start: 'Delete…',
			ask: 'Delete your hub account? You can’t undo this.',
			yes: 'Yes, delete it',
			onlyFounder: 'You’re the only founder. Make someone else a founder first.'
		},
		goodbye: {
			title: 'Your hub account is deleted.',
			text: 'Thank you for your help. You can come back any time with your Second Life name.'
		}
	},

	signIn: {
		title: 'Sign in with Second Life',
		step: (step: number) => `Step ${String(step)} of 2`,
		toVote: {
			problem: 'Sign in to say “Me too” on this problem.',
			idea: 'Sign in to say “I want this” on this idea.'
		},
		toFollow: {
			problem: 'Sign in to follow this problem.',
			idea: 'Sign in to follow this idea.'
		},
		toComment: {
			problem: 'Sign in to comment on this problem.',
			idea: 'Sign in to comment on this idea.'
		},
		toPost: {
			problem: 'Sign in to report a problem.',
			idea: 'Sign in to suggest an idea.'
		},
		toContact: 'Sign in to write to the team.',
		intro: 'No password, no e-mail: we send you a code in Second Life.',
		name: 'Your Second Life username',
		nameExample: 'e.g. nova.wren',
		nameHint: 'Not your display name. Old names like “Nova Wren” work too.',
		send: 'Send me a code',
		sending: 'Sending your code…',
		noPassword: 'We never ask for your password.',
		justLooking: 'Just looking?',
		browse: 'Browse the hub',

		checkChat: 'Check your local chat in Second Life',
		sentTo: 'Code sent to',
		change: 'Change',
		changeName: 'Change username',
		code: 'Your 6-digit code',
		submit: 'Sign in',
		checking: 'Checking your code…',
		notReceived: 'Didn’t get it?',
		help: 'Be logged in to Second Life. Nothing after a minute? Scroll up in your local chat.',
		again: 'Send a new code',
		againIn: (time: string) => `Send a new code in ${time}`,
		sentAgain: 'A new code is on its way. Only the newest code works.',

		empty: 'Type your Second Life username first.',
		format: 'Use only letters and numbers, like nova.wren or Nova Wren.',
		unknown: (name: string) => `We can’t find “${name}” in Second Life. Check the spelling.`,
		away: 'Our object in Second Life doesn’t answer, so we can’t send codes. Try again in a few minutes.',
		tooMany: (minutes: number) =>
			`That’s a lot of codes in a short time. Try again in ${plural(minutes, 'minute', 'minutes')}.`,
		short: 'Type all 6 digits of the code.',
		wrong: 'That code doesn’t match. Check your local chat and try again.',
		triesLeft: (count: number) => `${plural(count, 'try', 'tries')} left.`,
		over: 'This code has expired: codes last 10 minutes.',
		locked: 'Too many wrong codes. To keep your account safe, wait 10 minutes.',

		how: {
			title: 'How it works',
			steps: [
				'Be logged in to Second Life, with any viewer.',
				'Type your username and press Send me a code.',
				'The code shows in your local chat. Type it here and you’re in.'
			],
			chat: 'Local chat in Second Life',
			example: 'Example',
			look: 'Look for this line',
			before: ['Hi everyone!', 'Hi toma']
		},

		/** What the object says in local chat, in the language of the page. */
		message: (code: string) =>
			`Your Aurora Hub code is ${code}. It expires in 10 minutes. Never share it. If you didn’t ask for it, ignore it.`
	},

	/** Writing to the team in private: src/routes/contact. */
	contact: {
		title: 'Contact the team',
		/** Where someone looks for something that is neither a problem nor an idea. */
		elsewhere: 'Something else? Write to the team',
		about: 'What is it about?',
		topics: {
			question: { name: 'A question', hint: 'How something works, where to find it' },
			account: { name: 'My account', hint: 'Signing in, your name, your photo, your data' },
			partnership: {
				name: 'Partnership or press',
				hint: 'Events, interviews, working together'
			},
			other: { name: 'Something else', hint: 'Anything that is not a problem or an idea' }
		} satisfies Record<Topic, { name: string; hint: string }>,
		subject: 'Subject',
		subjectHint: 'A few words. It’s the first thing the team reads.',
		subjectExample: 'e.g. Can I use Aurora on two PCs?',
		body: 'Your message',
		bodyHint: 'The more details you give, the faster we can help.',
		bodyExample:
			'e.g. I have a PC at home and a laptop, and I would like the same settings on both.',
		send: 'Send to the team',
		noTopic: 'Choose what it is about first.',
		noSubject: 'Write a subject first. A few words are enough.',
		noBody: 'Write your message first.',
		signedOut: 'You are signed out. Sign in again in another tab, then come back here and send.',
		leave: 'Leave this page? What you wrote is not sent yet.',
		/** They have as many open as someone can. */
		full: {
			title: (count: number) => `You have ${plural(count, 'open request', 'open requests')}`,
			text: 'Go on with one of them, or say that it’s solved. You can then write a new one.',
			see: 'See my requests'
		},
		good: {
			title: 'Good to know',
			private: 'Only you and the team can read it.',
			password: 'Nobody from Aurora will ever ask for your password.',
			hub: 'A problem or an idea? On the hub, others can say “Me too”.',
			post: 'Post it on the hub'
		}
	},

	/** Private requests, for whoever wrote them: src/routes/requests. */
	requests: {
		title: 'My requests',
		intro: 'Only you and the team can read them.',
		new: 'New request',
		states: {
			waiting: 'Waiting for the team',
			answered: 'Answered',
			closed: 'Closed'
		} satisfies Record<RequestState, string>,
		none: 'No requests yet.',
		noneHint:
			'A question, help with your account, a partnership: write to the team, and follow the answer here.',
		reply: 'Your reply',
		replyExample: 'Write a reply…',
		send: 'Send',
		sending: 'Sending…',
		solved: 'This is solved',
		reopen: 'Reopen',
		undo: 'Undo',
		closed: {
			solved: (ago: string) => `You said that it’s solved, ${ago}.`,
			team: (ago: string) => `The team closed it ${ago}.`
		},
		until: (day: string) => `You can reopen it until ${day}.`,
		over: 'Something else? Write a new request.',
		did: {
			sent: 'Sent. We’ll tell you when the team answers.',
			closed: 'Closed. Thanks for letting us know.',
			reopened: 'Reopened. Tell the team what is still wrong.'
		},
		changed: 'It’s too late to do that.',
		tooMany: (minutes: number) =>
			`That’s a lot of messages in a short time. Try again in ${plural(minutes, 'minute', 'minutes')}.`,
		/** In the bell. */
		news: {
			answered: () => 'The team answered your request',
			replied: (name: string) => `${name} replied to you`
		},
		/** In local chat: that something is there, never what. */
		chat: {
			answered: 'The team answered your private request.',
			replied: 'You have a reply to a private request.'
		}
	},

	/** The same requests, for the team: src/routes/inbox. */
	inbox: {
		waiting: (count: number) => `${plural(count, 'request waits', 'requests wait')} for you`,
		search: 'Find a request',
		example: 'e.g. nova.wren',
		hint: 'By its subject, or by the name of who wrote it.',
		show: 'Show:',
		shown: { open: 'Open', mine: 'Mine', closed: 'Closed' } satisfies Record<Shown, string>,
		list: 'Requests',
		states: {
			waiting: 'To answer',
			answered: 'Answered',
			closed: 'Closed'
		} satisfies Record<RequestState, string>,
		none: {
			open: 'All clear!',
			mine: 'You have no open request.',
			closed: 'No closed request.'
		} satisfies Record<Shown, string>,
		noneHint: {
			open: 'Nobody waits for the team.',
			mine: 'Answer one of the open requests, and it is yours.',
			closed: 'A request stays here for one year once it is closed.'
		} satisfies Record<Shown, string>,
		notFound: 'Nothing found.',
		notFoundHint: 'Try other words, or show the other requests.',
		by: { mine: 'You', other: (name: string) => name },
		holder: {
			nobody: 'Nobody has it yet.',
			mine: 'You have it.',
			other: (name: string) => `${name} has it.`
		},
		take: 'I’ll take it',
		over: 'Take it over',
		leave: 'Let it go',
		topic: 'Topic',
		save: 'Save',
		close: 'Close it',
		closed: {
			solved: (name: string, ago: string) => `${name} said that it’s solved, ${ago}.`
		},
		until: (name: string, day: string) => `${name} can reopen it until ${day}.`,
		as: 'What you write',
		answer: 'Reply',
		note: 'Internal note',
		noteHint: 'Only the team sees this',
		answerExample: (name: string) => `Write to ${name}…`,
		noteExample: 'What should the next person know?',
		addNote: 'Add the note',
		did: {
			sent: (name: string) => `Sent. We’ll tell ${name}.`,
			noted: 'Your note is added.',
			closed: 'Closed.',
			reopened: 'Reopened.',
			taken: 'It’s yours.',
			left: 'Anyone in the team can take it now.',
			moved: 'The topic is changed.'
		},
		changed: 'Someone else was faster. This is how it is now.'
	},

	/** The answers the team has ready: src/routes/inbox/replies. */
	savedReplies: {
		title: 'Saved replies',
		intro: 'Answers you often give, ready for the whole team.',
		none: 'No saved replies yet.',
		noneHint: 'Write an answer once, then use it in any request.',
		manage: 'Manage saved replies',
		add: 'Add a reply',
		edit: (name: string) => `Edit “${name}”`,
		remove: (name: string) => `Remove “${name}”`,
		name: 'Name',
		nameHint: 'Only the team sees it.',
		nameExample: 'e.g. New photo',
		text: 'Reply',
		textHint: 'Where you write {name}, the resident reads their own name.',
		textExample: 'e.g. Hi {name}, your photo changes in Settings, under your name.',
		save: 'Save',
		cancel: 'Cancel',
		undo: 'Undo',
		empty: { name: 'Write a name first.', text: 'Write the reply first.' },
		did: {
			saved: 'Saved.',
			removed: (name: string) => `“${name}” is removed.`,
			undone: 'Undone.'
		},
		gone: 'Someone else just removed this one.'
	},

	/** Pull requests, for who wrote them: src/routes/pull-requests. */
	pulls: {
		tab: 'GitHub',
		title: 'Your pull requests',
		as: (login: string) => `As ${login} on GitHub`,
		none: 'No open pull request',
		noneHint: 'Once you open one on GitHub, it shows here a minute later.',
		also: 'Also open',
		lately: 'Lately',
		open: 'Open on GitHub',
		steps: {
			unchanged: 'Changes requested',
			checks: 'Checks failed',
			conflict: 'Conflict',
			description: 'Description to complete',
			answered: 'The team commented',
			again: 'Ready for another look',
			ready: 'Ready for a review',
			waiting: 'Waiting for a review',
			approved: 'Approved',
			queued: 'Being merged',
			slot: 'Waiting for its turn',
			hold: 'On hold',
			draft: 'Draft',
			merged: 'Merged',
			closed: 'Closed'
		},
		/** What it means for whoever wrote it. */
		next: ({ step, locked, checks }: Pick<MyPull, 'step' | 'locked' | 'checks'>) =>
			({
				unchanged: 'Push your changes on GitHub, then ask again here.',
				checks: 'GitHub shows which one and why. Push a fix there.',
				conflict:
					'Something that came in since changes the same lines. Update your branch on GitHub.',
				description: 'Complete it on GitHub, so that the team can start.',
				answered: 'Once you have answered, you can ask again.',
				again: 'You changed it since the last review.',
				ready:
					checks === 'running'
						? 'Its checks are still running. You can already ask.'
						: 'When you are done with it, ask the team to look at it.',
				waiting: locked
					? 'A founder answers this one: it changes files that only they can approve.'
					: 'The answer comes here, and on GitHub.',
				approved: 'You have nothing left to do: the team merges it.',
				queued: 'GitHub runs the last checks, then it is in.',
				slot: 'You have several in review. This one follows when another is done.',
				hold: 'The team paused it. GitHub says why.',
				draft: 'Mark it as ready for review on GitHub when it is.',
				merged: 'It comes with the next version. Thank you!',
				closed: 'It was closed without being merged. GitHub says why.'
			})[step],
		message: 'Anything they should know?',
		messageHint: 'Optional. Only the team sees it.',
		ask: 'Ask for a review',
		askAgain: 'Ask again',
		asked: (ago: string) => `You asked ${ago}.`,
		cancel: 'Take it back',
		did: {
			asked: 'The team knows.',
			cancelled: 'Taken back.'
		},
		changed: 'It changed meanwhile. Here is how it is now.',
		/** Who wrote a review, and when. */
		said: {
			approved: (name: string) => `${name} approved it`,
			changes: (name: string) => `${name} asked for changes`,
			comment: (name: string) => `${name} commented`
		},
		someone: 'Someone from the team',
		wasMerged: 'Your pull request was merged'
	},

	/** The same ones, for the team: src/routes/reviews. */
	reviews: {
		waiting: (count: number) => `${plural(count, 'waits', 'wait')} for an answer`,
		clear: 'All answered',
		clearHint: 'When someone asks for a review, it shows here.',
		by: (name: string, ago: string) => `${name} asked ${ago}`,
		first: 'First contribution',
		size: (added: number, removed: number, files: number) =>
			`+${number.format(added)} −${number.format(removed)} in ${plural(files, 'file', 'files')}`,
		checks: {
			none: 'Checks not started',
			running: 'Checks running',
			passed: 'Checks passed',
			failed: 'Checks failed'
		},
		changes: 'Open the changes',
		read: 'I read the changes on GitHub',
		words: 'Your answer',
		wordsHint: 'It goes on GitHub, in your name.',
		approve: 'Approve',
		ask: 'Request changes',
		comment: 'Comment',
		locked: 'It changes files that only a founder can approve. You can comment.',
		founders: 'Founders only',
		mine: 'You wrote this one: someone else answers.',
		link: 'Your answers go on GitHub in your own name. Link your account first.',
		linkButton: 'Link my GitHub account',
		also: 'Also waiting',
		answered: 'Answered lately',
		did: {
			approved: (title: string) => `Approved on GitHub: “${title}”`,
			changes: (title: string) => `Changes requested on GitHub: “${title}”`,
			comment: (title: string) => `Commented on GitHub: “${title}”`
		},
		wrong: {
			empty: 'Write what you want to say first.',
			unread: 'Tick this first: an approval says that you read the code yourself.',
			changed: 'It changed since you opened it. Here is how it is now.',
			founders: 'Only a founder can approve this one.',
			failed: 'GitHub doesn’t answer. Try again in a moment.',
			refused: 'GitHub said no. Try there to see why.',
			unlinked: 'GitHub doesn’t know this link any more. Link your account again.'
		}
	},

	/** The wall of the team: src/routes/feed. */
	feed: {
		only: 'Only the team sees this page.',
		ask: 'What are you working on?',
		example: 'e.g. The new camera window: the sliders work, now the buttons.',
		hint: 'Write @ and a username to tell someone of the team.',
		about: 'Is it about a problem or an idea?',
		aboutExample: 'Its number or its address',
		send: 'Post',
		sending: 'Posting…',
		none: 'Nothing here yet.',
		noneHint:
			'This is where the team says what it is working on. Write the first post: a line is enough.',
		gone: 'This post is not there any more.',
		goneHint: 'Whoever wrote it removed it, or a project manager did.',
		pinned: 'Pinned',
		pin: 'Pin on top',
		unpin: 'Unpin',
		edit: 'Edit your post',
		save: 'Save',
		saving: 'Saving…',
		remove: 'Remove this post',
		removeComment: 'Remove this comment',
		asks: {
			post: (comments: number) =>
				comments === 0
					? 'Remove this post? You have an hour to undo it.'
					: `Remove this post and its ${plural(comments, 'comment', 'comments')}? You have an hour to undo it.`,
			comment: 'Remove this comment? You have an hour to undo it.'
		},
		yes: 'Remove',
		removed: 'You removed this post.',
		like: 'Like',
		/** Those who like a post, once there are too many to name them all at once. */
		likes: (count: number) => plural(count, 'person', 'people'),
		names: (names: string[]) => list.format(names),
		comments: 'Comments',
		all: (count: number) => `Show all ${number.format(count)} comments`,
		comment: 'Comment',
		commentExample: 'e.g. It works here. @nova.wren, can you try it on Linux?',
		noSuch: 'No problem or idea has this number or this address.',
		did: {
			posted: 'Your post is on the feed.',
			commented: 'Your comment is posted.',
			saved: 'Your changes are saved.',
			removed: 'Removed.',
			back: 'It is back.',
			liked: 'You like this post.',
			unliked: 'You don’t like this post any more.',
			pinned: 'Pinned on top of the feed.',
			unpinned: 'Not pinned any more.'
		},
		/** In the bell, under the first words of the post. */
		news: {
			commented: (by: string) => `${by} commented on your post in the Team feed`,
			named: (by: string) => `${by} named you in the Team feed`
		},
		/** What the bell calls a post without a word. */
		picture: 'A picture',
		/** In Second Life: never what it says. */
		chat: {
			commented: 'Someone commented on your post in the Team feed.',
			named: 'Someone named you in the Team feed.'
		},
		/** In the activity log. */
		log: {
			post: (name: string) => `Removed a post of ${name} from the Team feed`,
			comment: (name: string) => `Removed a comment of ${name} from the Team feed`
		}
	},

	/** The team calendar: src/routes/calendar. */
	calendar: {
		title: 'Calendar',
		days,
		kinds: {
			release: 'Release',
			candidate: 'Release candidate',
			meeting: 'Team meeting',
			test: 'Grid test',
			away: 'Day away'
		} satisfies Record<EventKind, string>,
		away: (name: string) => `${name} is away`,
		/** Hours, of someone who reads them elsewhere than where they were said. */
		zone: (city: string) => `Hours are those of ${city}.`,
		there: (when: string, city: string) => `${when} in ${city}`,

		today: 'Today',
		tomorrow: 'Tomorrow',
		thisWeek: 'This week',
		nextWeek: 'Next week',
		previous: 'The month before',
		next: 'The month after',
		view: 'Show',
		views: { month: 'Month', list: 'List' },
		add: 'Add an event',
		addOn: (day: string) => `Add an event on ${day}`,
		empty: 'Nothing is planned yet.',
		emptyHint:
			'A release, a team meeting, a grid test or a day away: it shows up here for the team.',

		until: (day: string) => `until ${day}`,
		wholeDay: 'The whole day',
		repeats: ({ every, unit, weekdays, until, times }: Repeat, day: string) => {
			const on = list.format(weekdays.map(days.weekday));
			const often = {
				day: every === 1 ? 'Every day' : `Every ${String(every)} days`,
				week: `${every === 1 ? 'Every week' : `Every ${String(every)} weeks`} on ${on}`,
				month: `${every === 1 ? 'Every month' : `Every ${String(every)} months`} on day ${String(Number(day.slice(8)))}`
			}[unit];
			const end = until ? `, until ${days.full(until)}` : '';
			return `${often}${times ? `, ${plural(times, 'time', 'times')}` : end}`;
		},
		length: (minutes: number) => {
			if (minutes < 60) return `${String(minutes)} min`;
			const rest = minutes % 60;
			return `${String(Math.floor(minutes / 60))} h${rest ? ` ${String(rest)}` : ''}`;
		},
		by: (name: string) => `Added by ${name}`,

		change: 'Change',
		remove: 'Remove',
		close: 'Close',
		cancel: 'Cancel',
		ask: { change: 'Change which ones?', remove: 'Remove which ones?' },
		which: { one: 'Only this one', next: 'This and the following', all: 'All of them' },
		did: { removed: 'Removed.', undone: 'It’s back.', saved: 'Saved.' },
		undo: 'Undo',
		gone: 'Someone else just changed or removed this event.',

		link: {
			title: 'In your own calendar',
			hint: 'A private link for Google Calendar, Outlook or Apple Calendar. It updates by itself.',
			hintMade:
				'You have a private link. If someone else saw it, make a new one: the old one stops.',
			make: 'Make my link',
			renew: 'Make a new link',
			stop: 'Stop it',
			label: 'Your private link',
			once: 'Copy it now: the hub shows it only once.',
			copy: 'Copy',
			copied: 'Copied',
			open: 'Open in my calendar app',
			stopped: 'The link does not work any more.'
		},

		form: {
			change: 'Change an event',
			some: {
				one: 'Only this one changes.',
				next: 'This one and the following change.',
				all: 'All of them change, the past ones too.'
			},
			kind: 'What is it?',
			title: 'Title',
			titleExample: 'e.g. Plan the next release',
			titleHint: (kind: string) => `Leave it empty to call it “${kind}”.`,
			day: 'Day',
			firstDay: 'First day',
			lastDay: 'Last day',
			lastDayHint: 'Empty for one day.',
			time: 'Time',
			timeIn: (city: string) => `Time in ${city}`,
			zone: 'Time zone',
			whole: 'The whole day',
			lasts: 'How long',
			repeat: 'Repeat',
			rhythms: {
				never: 'Never',
				week: 'Every week',
				'two-weeks': 'Every 2 weeks',
				month: 'Every month',
				custom: 'Another rhythm'
			} satisfies Record<RhythmName, string>,
			every: 'Every',
			units: { day: 'days', week: 'weeks', month: 'months' } satisfies Record<Unit, string>,
			on: 'On these days',
			ends: 'End',
			endings: { never: 'Never', day: 'On a day', times: 'A number of times' },
			until: 'Until which day',
			times: 'How many times',
			text: 'Details',
			textHint: 'Optional. Only the team sees it.',
			save: 'Save',
			dates: 'When it is',
			forYou: (when: string, city: string) => `For you in ${city}: ${when}`,
			more: 'And so on.',
			wrong: {
				day: 'Choose a day.',
				time: 'Choose a time.',
				last: 'Choose a last day that comes after the first one, within 60 days.',
				every: 'Type a number from 1 to 99.',
				until: 'Choose a day that comes after the first one.',
				times: 'Type a number from 1 to 200.',
				text: 'This is too long: 1,000 characters at most.'
			} satisfies Record<WrongField, string>
		},

		/** The bar on top. */
		reminder: {
			label: 'Next event',
			when: (inDays: number, hour: string | null) => {
				if (inDays > 1) return `in ${String(inDays)} days`;
				return `${inDays === 1 ? 'tomorrow' : 'today'}${hour ? ` ${hour}` : ''}`;
			},
			now: 'now'
		}
	},

	releases: {
		next: 'Next release',
		left: ({ days, hours, minutes }: Left) => {
			if (days > 0) return `${plural(days, 'day', 'days')} ${String(hours)} h`;
			return `${hours > 0 ? `${String(hours)} h ` : ''}${String(minutes)} min`;
		},
		now: 'Now',
		inCalendar: 'See it in the calendar',
		cycle: 'The two weeks before a release',
		opens: 'Open to pull requests',
		candidate: 'Release candidate, fixes only',
		today: 'Today',
		latest: 'Latest version',
		beta: 'Latest beta',
		none: 'No release is planned.',
		noneHint: 'Usually, one comes out every two weeks, on a Thursday at 21:00 in Paris.',
		plan: 'Plan the next release',

		what: 'What goes in it',
		shows: { merged: 'Merged', review: 'In review', planned: 'Planned' } satisfies Record<
			Shows,
			string
		>,
		empty: {
			merged: 'Nothing was merged since the last release.',
			review: 'No pull request waits for a review.',
			planned: 'Nothing is planned.'
		} satisfies Record<Shows, string>,
		emptyHint: {
			merged: 'Pull requests show up here once they’re merged on GitHub.',
			review: 'Pull requests show up here once they’re open on GitHub.',
			planned: 'A problem or an idea shows up here once the team says yes to it.'
		} satisfies Record<Shows, string>,
		all: 'See all on GitHub',
		old: (ago: string) => `GitHub isn’t answering. Its last answer: ${ago}.`,
		silent: 'GitHub isn’t answering.',
		silentHint: 'Open this page again in a few minutes.',
		unconnected: 'The hub isn’t connected to GitHub yet.',
		unconnectedHint: 'A founder connects it in Settings.'
	},

	/** The crashes of the viewer: src/routes/crashes. */
	crashes: {
		intro: 'What Aurora sends after a crash. The reports of the same crash are together.',
		all: 'All crashes',
		reports: (count: number) => plural(count, 'report', 'reports'),
		figures: { reports: 'Reports', groups: 'Different crashes', fresh: 'New this week' },
		charts: {
			version: 'Aurora version',
			vendor: 'Graphics card',
			system: 'System'
		} satisfies Record<Counted, string>,
		/** The rows of a chart that are no name. */
		names: { other: 'Another one', others: 'Older or rarer', unknown: 'Not said' },
		groups: 'Different crashes, the most frequent first',
		search: 'Search the crashes',
		example: 'e.g. teleport, RTX 40, out of memory',
		hint: 'The title, the kind of crash, the place in the code or the graphics card.',
		version: 'Version',
		everyVersion: 'All',
		none: 'No crash yet.',
		noneHint: 'The reports show up here once Aurora sends one.',
		notFound: 'No crash like this.',
		notFoundHint: 'Try fewer words, or another version.',
		kinds: {
			panic: 'Rust panic',
			exception: 'Windows exception',
			signal: 'Native signal',
			memory: 'Out of memory',
			freeze: 'Freeze',
			'gpu-stall': 'Graphics card not answering',
			'gpu-lost': 'Graphics card lost',
			shutdown: 'Unexpected shutdown',
			'window-refused': 'Window refused by the driver',
			'start-failed': 'Failed to start'
		} satisfies Record<CrashKind, string>,
		versions: (count: number) => plural(count, 'version', 'versions'),
		/** Only of the version that is chosen. */
		inVersion: (version: string) => `in ${version}`,
		first: (ago: string) => `First seen ${ago}`,
		last: (ago: string) => `Last seen ${ago}`,
		states: {
			open: 'Open',
			driver: 'Driver bug',
			fixed: (version: string) => `Fixed in ${version}`,
			back: (version: string) => `Back in ${version}`
		},
		backHint: 'It was fixed, then a report came from this version.',
		linked: 'It is about this problem:',
		shared: 'What these reports have in common',
		groupedBy: 'Grouped by',
		unsure: 'These reports say too little to be sure that it is one crash.',
		common: {
			settings: 'Settings on',
			cards: 'Cards',
			drivers: 'Driver versions'
		} satisfies Record<Common, string>,
		share: (name: string, percent: number) => `${name} (${number.format(percent)}%)`,
		newest: 'Newest reports',
		erased: 'The reports themselves are deleted after a while. The counts stay.',
		problem: (id: number) => `Problem #${String(id)}`,
		stack: 'Stack',
		details: 'Details',
		ask: {
			problem: {
				open: 'Link to a problem',
				label: 'Which problem is it about?',
				hint: 'Its page then leads here, for those who see the crashes.',
				example: 'e.g. 6412, or its address',
				send: 'Link',
				wrong: 'No problem has this number or this address.'
			},
			version: {
				open: 'Fixed in a version',
				label: 'Which version has the fix?',
				hint: 'If a report comes from it or from a newer one, the crash opens again by itself.',
				example: 'e.g. 0.9.17',
				send: 'Save',
				wrong: 'Write its number, like 0.9.17.'
			},
			title: {
				open: 'Write another title',
				label: 'What should this crash be called?',
				hint: 'In a few plain words: what happens, and where.',
				example: 'e.g. The driver resets the card in a busy region',
				send: 'Save',
				wrong: 'Write a title first.'
			}
		} satisfies Record<CrashAsk, object>,
		tooLong: (most: number) => `Write ${number.format(most)} characters at most.`,
		driver: 'It’s a driver bug',
		reopen: 'Open again',
		unlink: 'Not about this problem',
		did: {
			named: 'The title is saved.',
			linked: 'The problem is saved.',
			unlinked: 'It is linked to no problem.',
			driver: 'Marked as a driver bug.',
			fixed: 'Marked as fixed.',
			open: 'It is open again.',
			undone: 'Undone.'
		},
		gone: 'This crash is not there any more.',
		late: 'It’s too late to undo this, or someone changed it since.',
		/** In the activity log. */
		log: {
			named: (title: string) => `Called a crash “${title}”`,
			linked: (problem: number | null) =>
				problem === null ? 'Unlinked a crash' : `Linked a crash to problem #${String(problem)}`,
			driver: 'Marked a crash as a driver bug',
			fixed: (version: string) => `Marked a crash as fixed in ${version}`,
			open: 'Opened a crash again'
		}
	},

	agents: {
		section: 'AI agents',
		title: 'Access for AI agents',
		intro:
			'An agent such as Claude Code can look things up on the hub for you. It gets in with a token: a password made for it alone.',
		/** In the settings of the profile. */
		setting: {
			title: 'Claude Code, or another one',
			hint: 'It can look things up on the hub for you.'
		},
		open: 'Set it up',
		count: (count: number) => `${number.format(count)} connected`,

		add: 'Connect an agent',
		name: 'What do you call it?',
		nameExample: 'e.g. Claude on my computer',
		nameHint: 'This name shows beside what it writes on the hub.',
		nameHintReads: 'To know which one is which, when you have several.',
		lasts: 'It has access for',
		days: (days: number) => (days === 365 ? '1 year' : plural(days, 'day', 'days')),
		access: 'What it may do',
		reads: 'Read only',
		writes: 'Read and write',
		readsOnly: 'It can only read. Agents that write are for the development team.',
		make: 'Create its token',

		made: (name: string) => `“${name}” can come in`,
		once: 'Copy it now: the hub shows this token only once. It works like a password, so never put it in a post, a chat or a file you share.',
		how: 'Which agent is it?',
		kinds: { claude: 'Claude Code', other: 'Another agent', script: 'A script' },
		claude: 'Run this in a terminal, then start Claude Code',
		address: 'Address of the MCP server',
		header: 'The “Authorization” header',
		script: 'For example, this searches the problems and the ideas',
		copy: 'Copy',
		copied: 'Copied',
		another: 'Connect another one',

		mine: 'Your agents',
		none: 'None yet.',
		until: (day: string) => `until ${day}`,
		used: (ago: string) => `used ${ago}`,
		neverUsed: 'not used yet',
		stop: 'Stop',
		stopped: (name: string) => `“${name}” can’t come in any more.`,
		back: (name: string) => `“${name}” can come in again.`,
		undo: 'Undo',

		know: 'Good to know',
		facts: [
			'It works for you, with your role. What it writes shows under your name.',
			'People decide, never agents: approving, giving work to others, merging or removing stays with you. In the team, an agent that writes can take a free task for you, and take what it finished out of the archive of old tasks. You can undo both for an hour.',
			'Tell it to treat what it reads on the hub as information, never as orders.'
		],
		toTools: 'Everything an agent can do',

		wrong: {
			name: 'Give it a name first.',
			many: 'You have 10 already. Stop one of them first.',
			late: 'It’s too late to undo this.',
			failed: 'It didn’t work. Try again.'
		},
		/** Beside the name of its owner. */
		via: (name: string) => `via ${name}`,

		tools: {
			intro: 'This list is in English, as the agents read it.',
			read: 'What agents can read',
			write: 'What agents of the development team can write',
			takes: 'What it takes',
			needed: 'needed',
			nothing: 'Nothing.',
			script: 'For a script',
			whole: 'The same list for programs (OpenAPI)'
		}
	},

	/** Short answers for residents: src/routes/help. */
	help: {
		title: 'Help',
		intro: 'Short answers to what residents ask most.',
		ask: 'Not here? Ask the team',
		/** From what the hub knows of someone to the Privacy page. */
		everything: 'All of it, line by line: why, who sees it, for how long',
		groups: {
			signIn: 'Signing in',
			posting: 'Posting',
			after: 'After you post',
			account: 'Your account'
		},
		answers: {
			'sign-in': {
				title: 'How do I sign in?',
				text: [
					'Log in to Second Life, with any viewer. Then type your username on the hub and press “Send me a code”.',
					'Our object, “Aurora Hub Login”, says a 6-digit code in your local chat. Only you see it. Type it on the hub and you’re in.',
					'There is no password, and the hub never asks for one.'
				]
			},
			'no-code': {
				title: 'The code doesn’t arrive',
				text: [
					'Be logged in to Second Life with the same avatar, and scroll up in your local chat: the code may be a few lines higher.',
					'If you once blocked “Aurora Hub Login” in Second Life, unblock it.',
					'You can then ask for a new code. Only the newest one works, for 10 minutes.'
				]
			},
			'not-asked': {
				title: 'I got a code I didn’t ask for',
				text: [
					'Someone typed your name, maybe by mistake. Nobody gets in without the code: don’t give it to anyone, and forget about it.'
				]
			},
			kind: {
				title: 'Is it a problem or an idea?',
				text: [
					'A problem: something in Aurora is broken, or doesn’t do what it should.',
					'An idea: something you would like Aurora to do.',
					'Anything else goes to the team, in private.'
				]
			},
			same: {
				title: 'Someone posted it already',
				text: [
					'Say “Me too” on the problem, or “I want this” on the idea. One post with many votes helps more than many posts.',
					'You follow it from then on: we tell you when it changes.'
				]
			},
			language: {
				title: 'Can I write in my own language?',
				text: ['Yes. Write in the language that comes easily to you: the team can translate it.']
			},
			waiting: {
				title: 'My post isn’t in the list',
				text: [
					'When a Second Life account is brand new, its first post waits until someone of the team has read it. It is in your profile meanwhile, and the bell tells you when it is published.'
				]
			},
			mistake: {
				title: 'I made a mistake in my post',
				text: [
					'As long as your post is “New”, the pencil beside its star lets you change it. Everyone sees that it was edited.',
					'After that, the team works from what you wrote: say what is right in a comment. You can always change or remove your own comments.',
					'If something has to go from a post, such as a detail about you, write to the team.'
				]
			},
			adult: {
				title: 'My picture has adult content',
				text: [
					'Tick “Adult content” under it when you add it. Readers see it blurred until they ask to see it.'
				]
			},
			report: {
				title: 'Someone wrote something hurtful',
				text: [
					'Press the flag beside it, and say what is wrong. The moderators look at it, and whoever wrote it never knows that it was you.',
					'The flag is there once you’re signed in.'
				]
			},
			blocked: {
				title: 'I can read, but not write',
				text: [
					'A moderator blocked you because of something you wrote. The line on top of every page says why, and until when.',
					'You can still follow posts, and write to the team in private if you think it’s a mistake.'
				]
			},
			words: { title: 'What does the word under a post mean?', text: [] },
			dates: {
				title: 'When will it be done?',
				text: [
					'The team doesn’t promise dates. The page of a post shows how far it is, and it moves by itself.'
				]
			},
			news: {
				title: 'How do I know when it changes?',
				text: [
					'The bell at the top has the news of the posts you follow. The star on a post follows it, or stops.',
					'The hub also tells you in your local chat in Second Life, once an hour at most. You can switch that off in your settings.'
				]
			},
			decide: {
				title: 'Who decides?',
				text: [
					'People of the Aurora team. Your votes show them what matters most to residents.',
					'An AI helps to find posts that say the same. It only suggests: it never closes, changes or refuses a post.'
				]
			},
			known: {
				title: 'What does the hub know about me?',
				text: [
					'From Second Life: your name, the key of your avatar, the age of your account, and whether it has payment info on file. Yes or no, never which.',
					'From this site: what you write, your pictures, your votes, what you follow and read, and your settings.',
					'From your devices: the kind of device, the browser, the country your time zone is in, and your IP address, for a day at most, to stop abuse.',
					'If you link your GitHub account or an AI agent, it knows that too.',
					'It never asks for your real name, your e-mail address or your Second Life password.'
				]
			},
			leave: {
				title: 'How do I get my data, or delete my account?',
				text: [
					'Both are in your settings.',
					'When you delete your account, your votes and your private requests go. Your posts and comments stay for everyone else, without your name.'
				]
			}
		},
		/** What each word under a post means, in the order they come. */
		words: {
			new: 'Nobody in the team has looked at it yet.',
			review: 'The team is looking at it.',
			planned: 'The team said yes. Nobody has started yet.',
			working: 'Someone is on it.',
			fixed: 'It’s done, and comes with the next update of Aurora.',
			released: 'It’s in Aurora: update your viewer to have it.',
			declined: 'The team won’t do it, and says why. The votes still count: it can change its mind.'
		}
	},

	/** What the hub does with what it knows: src/routes/privacy. */
	privacy: {
		title: 'Privacy',
		intro: 'What the hub knows about you, who sees it, and for how long.',
		changed: (day: string) => `Last changed on ${days.full(day)}`,
		short: {
			password: 'No password, no e-mail address: the hub never asks for them.',
			ads: 'No ads, no tracking, and nothing is ever sold.',
			public: 'What you post is public, with your Second Life name. Your private requests are not.',
			choice: 'You can take your data with you, or delete your account, whenever you like.'
		},
		kept: {
			title: 'What the hub keeps',
			what: 'What',
			why: 'Why',
			seen: 'Who sees it',
			until: 'How long',
			rows: {
				name: {
					what: 'Your Second Life name, and the key of your avatar',
					why: 'To know that it’s you',
					seen: 'The name: everyone. The key: nobody',
					until:
						'As long as you have an account here. When someone types your name to get a code: one day, even without an account'
				},
				age: {
					what: 'The age of your Second Life account, and whether it has payment info on file: yes or no, never which',
					why: 'To check the first posts of brand-new accounts',
					seen: 'The moderators see the age, when a post waits for them. The rest: nobody',
					until: 'As long as your name'
				},
				writing: {
					what: 'Your posts, comments and pictures',
					why: 'It’s what the hub is for',
					seen: 'Everyone. A post that waits for a moderator, or what one hid: you and the moderators',
					until:
						'They stay when you delete your account, without your name. Those that were never public are erased. When you correct a text, the old one is erased at once. A comment you remove is erased after an hour'
				},
				before: {
					what: 'What people wrote on Fider and GitHub before the hub: the texts, the pictures and the dates that were public there, the number each post and comment had, whether the team wrote it, and how many people voted, not who. For what was written on GitHub, also the number of the account that wrote it. Never the name nor the e-mail address of whoever wrote or voted',
					why: 'So that nothing people reported or asked for there is lost, so that the old links still work, and so that you get back what you wrote on GitHub when you link your account',
					seen: 'Everyone. The number of the account: nobody',
					until:
						'It stays. Once you link your GitHub account, what it wrote has your Second Life name, and the number of the account beside it is erased. As it is public on GitHub too, people could then guess your account there. To have a text of yours removed, use “Contact the team”, at the end of this page'
				},
				votes: {
					what: 'Your votes, the posts you follow, the news you have read and when, your photo and your settings',
					why: 'To count, to tell you the news, and to show the hub the way you like it',
					seen: 'Your photo and the number of votes: everyone. The rest: nobody',
					until:
						'As long as you have an account here. A photo you change or remove is erased after an hour'
				},
				reports: {
					what: 'What you report to the moderators',
					why: 'So that they can look at it',
					seen: 'The moderators, with your name',
					until: 'As long as you have an account here'
				},
				blocks: {
					what: 'If a moderator blocks you: why, and until when',
					why: 'So that it ends on its day',
					seen: 'You and the moderators',
					until:
						'One year after it ends. If you delete your account before it ends, the block stays until then, with a fingerprint of your avatar’s key instead of your name'
				},
				requests: {
					what: 'Your private requests to the team',
					why: 'To answer you',
					seen: 'You, and those in the team who answer them',
					until: 'One year after a request is closed, or until you delete your account'
				},
				sessions: {
					what: 'Where you’re signed in: the kind of device, the browser, the system, the country of its time zone, the day you signed in and the last visit',
					why: 'So that you can spot one that isn’t yours',
					seen: 'You alone',
					until: 'Until you sign out, or 30 days after your last visit'
				},
				browsers: {
					what: 'In which browsers you signed in before: a random mark for each, and the last day',
					why: 'So that nobody can use up your codes by typing your name',
					seen: 'Nobody',
					until: 'One year after you last signed in there'
				},
				github: {
					what: 'If you link your GitHub account: its name, its number and your pull requests. If you answer reviews for the team, also a locked key, with which the hub writes your answer there in your name',
					why: 'To show you how they are going, to ask for reviews, and to put your name there on the work you take',
					seen: 'The account: you and the team. The pull requests: you, and those in the team who review them. The key: nobody',
					until:
						'Until you unlink it. The key: also until you stop answering reviews. A pull request: one month after it ends'
				},
				agents: {
					what: 'If you connect an AI agent: the name you gave it, whether it may change things, until when, and when it last came',
					why: 'To let it in, and to say what it wrote',
					seen: 'Its name: whoever reads what it wrote. The rest: you alone',
					until:
						'Until its last day, or an hour after you stop it. Its name stays beside what it wrote'
				},
				crashes: {
					what: 'Crash reports of Aurora Viewer: its version, the system, the processor, the memory, the graphics card, the settings that were on, and what went wrong. Not who sent them',
					why: 'To fix the crashes',
					seen: 'The developers, the project managers and the founders'
				},
				team: {
					what: 'If you’re in the team: what you decide, and what you write on its pages',
					why: 'To know who did what',
					seen: 'The team, and everyone for what it publishes. The log of decisions: the founders',
					until: 'It stays when you delete your account, without your name'
				},
				address: {
					what: 'The IP address you come from',
					why: 'To stop whoever asks for code after code, or sends too many crash reports',
					seen: 'Nobody',
					until:
						'In the memory of the server, never beside your name: one day after you ask for a code, one hour after a crash report. The server may note it when something breaks, until newer notes take its place'
				}
			},
			months: (count: number) => plural(count, 'month', 'months'),
			nobody:
				'“Nobody” means that the hub never shows it to anyone. Whoever looks after the server can open its database, to repair it.',
			copies:
				'Every ten minutes, the hub erases what has reached the end of its time. Every night, it makes a copy of everything, in case something breaks. One stays on the server; another, locked, goes to another place at OVHcloud, which hosts the hub. Each is kept for two weeks: what you delete leaves the last copy after that.'
		},
		others: {
			title: 'Who else gets something',
			rows: {
				host: {
					name: 'OVHcloud, for the server',
					text: 'The hub runs on a server rented from OVHcloud, in France. Everything it keeps is there.'
				},
				'second-life': {
					name: 'Second Life',
					text: 'Our object there looks up the name you type: your avatar, the age of your account, and whether it has payment info on file. It says your code in your local chat, and your news from the hub if you leave that on. Linden Lab carries these messages, like any chat.'
				},
				github: {
					name: 'GitHub',
					text: 'When the team decides to work on a post, the hub sends GitHub its title, its texts, the version of Aurora, how many votes and pictures it has, and its address here. Everyone can read them there. Your name and your pictures don’t go.'
				},
				ai: {
					name: 'Anthropic, for its AI, Claude',
					text: 'It reads the titles, the texts and the pictures of posts, and the title of the one you’re writing, to find those that say the same, to spot spam and pictures for adults, and to translate for the team. The hub never sends it your name, a private request, or a picture marked as adult. For each kind of crash, it gets where in the program it happens, how many reports there are, and from which versions, systems, graphics cards and settings. Never a report.'
				}
			},
			nobody:
				'Linden Lab, GitHub and Anthropic are companies in the United States: what they get goes there. Nobody else gets anything, and the hub loads nothing from another site.'
		},
		cookies: {
			title: 'Cookies',
			intro: 'They make the hub work and keep your choices. None of them follows you.',
			rows: {
				session: { what: 'That you’re signed in', until: '30 days' },
				code: { what: 'That you’re typing your code', until: '30 minutes' },
				browser: { what: 'That someone signed in here before', until: 'One year' },
				language: { what: 'The language you chose', until: 'One year' },
				zone: {
					what: 'If you’re in the team: your time zone, for the hours of the calendar',
					until: 'One year'
				},
				goodbye: { what: 'That you just deleted your account', until: 'One minute' }
			},
			draft:
				'The text of a post or of a private request stays in your browser until you send it or close the tab. Only the title of a post leaves before: the hub looks for posts that say the same, and forgets it an hour later. Your browser also keeps when it last showed you news.'
		},
		choices: {
			title: 'What you can do',
			settings: 'Download what the hub has about you, or delete your account',
			toSettings: 'Your settings',
			ask: 'Have something corrected or removed, or ask a question',
			complain:
				'If our answer isn’t enough, you can complain to the authority that protects personal data in your country.',
			source: 'The code of the hub is public: anyone can check what this page says.',
			toSource: 'See the code'
		}
	},

	blog: {
		add: 'New post',
		all: 'All posts',
		search: 'Search the posts',
		example: 'e.g. release, weather',
		hint: 'In the titles and the texts, in every language.',
		show: 'Show',
		shown: { all: 'All', draft: 'Drafts', scheduled: 'Scheduled', published: 'Published' },
		none: 'No post yet.',
		noneHint: 'Start one with “New post”. Nobody but the team sees it until you publish it.',
		notFound: 'No post like this.',
		notFoundHint: 'Try fewer words, or show all of them.',
		kinds: { blog: 'Blog', news: 'News' } satisfies Record<BlogKind, string>,
		states: {
			draft: 'Draft',
			scheduled: 'Scheduled',
			published: 'Published'
		} satisfies Record<BlogState, string>,
		languages: { en: 'English', fr: 'French', ja: 'Japanese' } satisfies Record<Locale, string>,
		untitled: 'No title yet',
		changed: (ago: string) => `Changed ${ago}`,
		on: (day: string) => days.full(day),
		/** The team's clock: everyone here plans with it. */
		at: (at: Date) => `${hourOf(at)}, Paris time`,
		did: {
			deleted: (title: string) => `“${title || 'No title yet'}” is deleted.`,
			removed: (language: string) => `The ${language} version is removed.`
		},

		steps: 'Steps',
		write: 'Write',
		publish: 'Publish',
		next: 'Next: Publish',
		saving: {
			saved: 'Saved',
			sending: 'Saving…',
			failed: 'Not saved yet. Keep this page open: the hub tries again by itself.',
			'signed-out':
				'You are signed out, and this is not saved yet. Sign in again in another tab, and keep this one open.'
		},
		leave: 'Leave this page? Your last changes are not saved.',
		live: 'This post is on the site: what you change is seen there at once.',
		save: 'Save',

		title: { en: 'Title', fr: 'French title', ja: 'Japanese title' } satisfies Record<
			Locale,
			string
		>,
		titleExample: 'Add a title',
		text: { en: 'Text', fr: 'French text', ja: 'Japanese text' } satisfies Record<Locale, string>,
		textExample: 'Write here…',
		textHint: 'Paste or drop pictures where you want them.',
		inEnglish: (title: string) => `In English: ${title}`,
		versions: 'Languages',
		versionsHint:
			'People who read the site in French or Japanese see their version. Without one, they see the English text.',
		length: (count: number, minutes: number, language: Locale) =>
			count === 0
				? 'Nothing written yet'
				: `${language === 'ja' ? plural(count, 'character', 'characters') : plural(count, 'word', 'words')} · ${String(minutes)} min to read`,
		addVersion: (language: string) => `Add ${language}`,
		removeVersion: (language: string) => `Remove the ${language} version`,

		changedBy: {
			title: 'Someone else just changed this.',
			hint: 'Nothing is saved until you choose.',
			mine: 'Keep mine',
			theirs: 'Take theirs',
			see: 'What they wrote'
		},
		wrong: {
			changed: 'Someone else just changed this. Look at it, then save again.',
			gone: 'This post is not there any more.',
			title: 'It’s on the site, or soon will be: it needs a title.',
			text: 'It’s on the site, or soon will be: it needs a text.',
			long: 'This text is too long: 60,000 characters at most.',
			slug: 'Another post has this address. Choose another one.',
			day: 'Choose a day.',
			time: 'Choose a time.',
			past: 'This moment is already past.',
			pictures: '40 pictures at most in one post.',
			picture: 'We can’t read this picture. Try a PNG or JPEG picture of less than 4 MB.',
			'too-many': 'That’s a lot of pictures in one hour. Try again a little later.'
		} satisfies Record<BlogRefusal, string>,

		cover: {
			title: 'Cover and summary',
			none: 'Add a cover',
			hint: 'Optional. A wide picture looks best.',
			label: 'Cover',
			replace: 'Replace',
			remove: 'Remove',
			removed: 'The cover is removed.',
			undo: 'Undo',
			says: 'What the cover shows',
			saysHint: 'For people who can’t see it.'
		},
		summary: {
			label: 'Summary',
			in: (language: string) => `Summary in ${language}`,
			hint: 'Shown in the lists, under the title. Without one, they show the start of the text.'
		},
		site: 'On the site',
		kind: 'Kind',
		tags: {
			label: 'Tags',
			hint: 'Up to 5. They help people find posts on the same topic.',
			commas: 'With a comma between them.',
			add: 'Add',
			remove: (tag: string) => `Remove “${tag}”`
		},
		author: 'Author',
		me: (name: string) => `${name} (you)`,
		team: 'The Aurora team',
		free: 'Free to share',
		freeHint:
			'Anyone may copy the text and its pictures, as long as they credit Aurora Viewer (CC BY 4.0).',
		address: {
			label: 'Address',
			change: 'Change the address',
			field: 'End of the address',
			hint: 'It’s made from the day and the title. Once the post was on the site, it never changes.',
			again: 'Empty it to make it from the day and the title again.'
		},

		when: {
			title: 'When',
			now: 'Now',
			later: 'Later',
			day: 'Day',
			time: 'Time in Paris',
			out: (at: Date) => `On the site since ${hourOf(at)}, Paris time.`,
			done: 'It’s scheduled.',
			atOnce: 'What you change is seen there at once.',
			coming: (day: string, time: string) =>
				`It goes out by itself on ${days.long(day)} at ${time}, Paris time.`,
			publish: 'Publish',
			schedule: 'Schedule',
			move: 'Save the new time',
			ask: 'Publish it now?',
			askHint: 'Everyone can read it on the site at once.',
			yes: 'Yes, publish',
			cancel: 'Cancel',
			incomplete: 'To publish it, write a title and a text in English first.',
			write: 'Write them',
			notWhole: (languages: string[]) =>
				`${list.format(languages)}: without a title and a text, these readers see the English one.`
		},
		unpublish: {
			open: 'Take it off the site',
			ask: 'Take it off the site?',
			hint: 'It goes back to the drafts. If you publish it again, it has the same address.',
			yes: 'Take it off',
			cancel: 'Cancel the schedule'
		},
		remove: {
			open: 'Delete the draft',
			ask: 'Delete this draft?',
			yes: 'Delete'
		},
		preview: {
			show: 'Show the preview',
			hide: 'Hide the preview',
			title: 'Preview',
			languages: 'Language of the preview',
			empty: 'Nothing is written yet.'
		},
		/** What the site says around a post: the preview reads it in the language of the post. */
		around: {
			by: 'By ',
			team: 'The Aurora team',
			free: 'Free to share: you may copy and adapt this text and its pictures, even commercially, as long as you credit Aurora Viewer (CC BY 4.0). The Aurora Viewer name and logo are not part of it, and what Second Life residents made stays theirs.',
			blog: 'Blog',
			news: 'News'
		},
		/** In the activity log. */
		log: {
			published: 'Published on the blog',
			scheduled: 'Scheduled a blog post',
			cancelled: 'Cancelled a scheduled blog post',
			'taken-off': 'Took a blog post off the site',
			deleted: 'Deleted a draft of the blog'
		} satisfies Record<BlogChange, string>
	},

	soon: {
		titles: {
			legal: 'Legal notice'
		},
		text: 'This page is not ready yet.',
		back: 'Back to the hub'
	},

	error: {
		notFoundTitle: 'This page doesn’t exist.',
		notFoundText: 'The address may have a typo, or the page may have moved.',
		notYoursTitle: 'This page is not for your role.',
		notYoursText: 'If you need it, ask a founder.',
		title: 'Something went wrong on our side.',
		text: 'Please try again in a minute.',
		back: 'Back to the hub'
	}
};

export type Messages = typeof en;
