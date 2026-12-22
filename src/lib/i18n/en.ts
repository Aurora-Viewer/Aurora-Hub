import type { Kind, Status } from '../board.ts';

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
		menu: 'Menu'
	},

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

	soon: {
		titles: {
			'sign-in': 'Sign in',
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
		title: 'Something went wrong on our side.',
		text: 'Please try again in a minute.',
		back: 'Back to the hub'
	}
};

export type Messages = typeof en;
