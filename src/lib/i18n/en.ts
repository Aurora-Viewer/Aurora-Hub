import type { Kind, Status } from '../board.ts';
import type { Role } from '../roles.ts';

// The hub's texts in English, the language the others follow. Words: docs/SPEC.md, section 2.

const number = new Intl.NumberFormat('en');
const plural = (count: number, one: string, other: string) =>
	`${number.format(count)} ${count === 1 ? one : other}`;

const noun = {
	problem: (count: number) => plural(count, 'problem', 'problems'),
	idea: (count: number) => plural(count, 'idea', 'ideas')
};

export const en = {
	siteName: 'Aurora Hub',
	testSite: (version: string) =>
		`Test site: anything here can be erased at any time. Version ${version}`,

	header: {
		sections: 'Hub sections',
		skip: 'Skip to the content',
		problems: 'Problems',
		ideas: 'Ideas',
		language: 'Language',
		signIn: 'Sign in',
		signOut: 'Sign out',
		account: 'Your account',
		menu: 'Menu'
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
		back: { problem: 'All problems', idea: 'All ideas' },
		vote: {
			problem: (count: number) => `Me too, ${plural(count, 'resident', 'residents')}`,
			idea: (count: number) => `I want this, ${plural(count, 'resident', 'residents')}`
		},
		voteToSignIn: {
			problem: (count: number) =>
				`Sign in to say Me too, ${plural(count, 'resident', 'residents')}`,
			idea: (count: number) =>
				`Sign in to say I want this, ${plural(count, 'resident', 'residents')}`
		}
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

	signIn: {
		title: 'Sign in with Second Life',
		step: (step: number) => `Step ${String(step)} of 2`,
		toVote: {
			problem: 'Sign in to say “Me too” on this problem.',
			idea: 'Sign in to say “I want this” on this idea.'
		},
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
			`Your Aurora Hub code is ${code}. It expires in 10 minutes. Never share it.`
	},

	soon: {
		titles: {
			post: 'Post it',
			help: 'Help',
			privacy: 'Privacy',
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
