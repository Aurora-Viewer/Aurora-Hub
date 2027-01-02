import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import type { Kind, Source, Status } from '../../board.ts';
import { rightsOf, type Role } from '../../roles.ts';
import { mergePosts } from '../moderation.ts';
import { addPost } from '../posting.ts';
import { wordsToKeep } from '../words.ts';
import type { Database } from './index.ts';
import { addMadeUpArchive } from './made-up-archive.ts';
import { addMadeUpArticles } from './made-up-blog.ts';
import { addMadeUpTasks } from './made-up-tasks.ts';
import { fillWithMadeUpCrashes } from './made-up-crashes.ts';
import { addMadeUpTests } from './made-up-tests.ts';
import {
	blogPost,
	comment,
	epic,
	feedComment,
	feedLike,
	feedPost,
	person,
	post,
	postStep,
	setting,
	task,
	test,
	vote,
	work
} from './schema.ts';

// Made-up posts, so that the hub looks alive on a PC and in the tests. Nobody here exists, and
// nothing was really reported: never copy a real post, name or place into this file.

/**
 * Change it with what is below, and in made-up-tasks.ts, made-up-archive.ts, made-up-tests.ts,
 * made-up-crashes.ts and made-up-blog.ts: a PC and the test site then get the new posts for the old ones.
 */
const EDITION = '14';

interface MadeUpPost {
	kind: Kind;
	title: string;
	body: string;
	votes: number;
	comments: number;
	status: Status;
	releasedIn?: string;
	/** Why it is not planned. */
	whyNot?: string;
	/** What the team said on how it goes. */
	updates?: string[];
	/** Testers have it. */
	beta?: boolean;
	/** What the team asks everyone, with the answers. */
	question?: { asked: string; answers: string[]; helped?: boolean };
	/** Someone of the team works on it. */
	held?: boolean;
	/** The team highlighted it, and why. */
	matters?: string;
	/** It was on that board before the hub, and had so many of its votes there. */
	from?: { board: Source; votes: number };
}

// The oldest first: the last one gets the highest number.
const POSTS: MadeUpPost[] = [
	{
		kind: 'problem',
		title: 'Snapshot window forgets its size',
		body: 'After a relog the snapshot window opens small again, and I resize it every time.\n\nThe other windows remember their size.',
		votes: 38,
		comments: 6,
		status: 'released',
		releasedIn: '0.9.16'
	},
	{
		kind: 'idea',
		title: 'See who looked at my profile',
		body: 'A list of the people who opened my profile this week.',
		votes: 26,
		comments: 7,
		status: 'declined',
		whyNot: 'Second Life never tells a viewer who opened a profile, so no viewer can show it.',
		from: { board: 'fider', votes: 26 }
	},
	{
		kind: 'idea',
		title: 'Bigger text option for chat and IMs',
		body: 'A simple setting to make chat text larger, for tired eyes.',
		votes: 88,
		comments: 11,
		status: 'released',
		releasedIn: '0.9.15'
	},
	{
		kind: 'problem',
		title: 'Name tags overlap in crowded places',
		body: 'With 40 or more avatars around, the tags stack on top of each other.\n\nMoving the camera closer does not separate them.',
		votes: 57,
		comments: 14,
		status: 'fixed',
		updates: ['We found the cause: the tags forgot how tall they are.'],
		beta: true
	},
	{
		kind: 'problem',
		title: 'Friends list shows people online who left an hour ago',
		body: 'They stay in the online part of the list until I log out and back in.',
		votes: 29,
		comments: 8,
		status: 'released',
		releasedIn: '0.9.15'
	},
	{
		kind: 'idea',
		title: 'Photo mode: 360° snapshots',
		body: 'Export 360° snapshots that open in panorama viewers.',
		votes: 54,
		comments: 8,
		status: 'working',
		updates: ['The first pictures work. We are making them sharper before you can try them.'],
		held: true
	},
	{
		kind: 'problem',
		title: 'Sliders in the camera window jump back',
		body: 'I drag the zoom slider, let go, and it goes back to where it was.',
		votes: 12,
		comments: 3,
		status: 'released',
		releasedIn: '0.9.16'
	},
	{
		kind: 'problem',
		title: 'Shadows disappear when I turn the camera quickly',
		body: 'They come back after about a second, when the camera stops.',
		votes: 33,
		comments: 5,
		status: 'planned'
	},
	{
		kind: 'idea',
		title: 'Outfit thumbnails in the Appearance window',
		body: 'Show a small picture of each saved outfit, to find it at a glance.\n\nI have more than two hundred outfits, and the names alone do not help.',
		votes: 210,
		comments: 37,
		status: 'planned',
		question: {
			asked: 'Would the picture taken when you save an outfit be enough?',
			answers: [
				'The picture from when I save it is enough for me.',
				'I would like to take a new one after I change my hair.',
				'Enough for me too!',
				'Yes, as long as I can change it later.',
				'Yes!'
			]
		}
	},
	{
		kind: 'problem',
		title: 'Typing in chat moves my avatar',
		body: 'When the chat bar loses the focus, the letters W, A, S and D make me walk.',
		votes: 18,
		comments: 4,
		status: 'declined',
		whyNot:
			'It is a setting: Preferences › Move & View › “Letter keys”. Choose “Start a chat” and the letters stay in the chat bar.'
	},
	{
		kind: 'problem',
		title: 'Teleport sometimes ends on a grey screen until relog',
		body: 'About one teleport in twenty stays grey; moving the camera does nothing.\n\nThe chat still works, and people around see me.',
		votes: 96,
		comments: 31,
		status: 'working',
		matters: 'It cuts people off from their friends.',
		updates: [
			'We can make it happen here now, about one teleport in thirty.',
			'We found the cause. The fix is being tested in busy places this week.'
		],
		question: {
			asked:
				'When the screen stays grey, does the **mini-map** still move?\n\nIf you can, tell us how long you waited too.',
			answers: [
				'Yes, the mini-map moves, and I see the other avatars on it.',
				'Same here: it moves. I waited two minutes once, still grey.',
				'It did not move for me, but the chat worked.'
			],
			helped: true
		}
	},
	{
		kind: 'problem',
		title: 'Sounds cut out when many people talk',
		body: 'Voice becomes choppy with more than ten people around, and the other sounds stop.',
		votes: 24,
		comments: 9,
		status: 'review'
	},
	{
		kind: 'idea',
		title: 'Pin favourite landmarks on the mini-map',
		body: 'Let me pin a few landmarks so they show on the mini-map, like friends do.',
		votes: 133,
		comments: 18,
		status: 'review',
		from: { board: 'fider', votes: 118 }
	},
	{
		kind: 'problem',
		title: 'Inventory window freezes for a few seconds when opening a big folder',
		body: 'Opening a folder with a few thousand items locks the whole viewer for 3 to 5 seconds.\n\nIt only happens the first time after I log in.',
		votes: 142,
		comments: 23,
		status: 'review',
		question: {
			asked:
				'How many items are in the folder that freezes, roughly? And does it also freeze the **second** time you open it?',
			answers: [
				'About 4,000 items. The second time it opens at once.',
				'Mine has 2,500 and it freezes every time.'
			]
		}
	},
	{
		kind: 'problem',
		title: 'Group chat opens in a new window every time',
		body: 'I dock it, close it, and the next message opens it floating again.',
		votes: 16,
		comments: 2,
		status: 'new'
	},
	{
		kind: 'idea',
		title: 'Translate chat messages inline',
		body: 'A small translate button under a message, in local chat and in IMs.',
		votes: 98,
		comments: 12,
		status: 'new'
	},
	{
		kind: 'problem',
		title: 'Water looks pixelated far away',
		body: 'Near the horizon the waves turn into small squares that shimmer.',
		votes: 27,
		comments: 6,
		status: 'review'
	},
	{
		kind: 'problem',
		title: 'Media stream keeps playing after leaving the parcel',
		body: 'The parcel music goes on for a minute after crossing to a parcel with no stream.',
		votes: 21,
		comments: 4,
		status: 'new'
	},
	{
		kind: 'problem',
		title: 'Mesh hair flickers in water reflections',
		body: 'Alpha-blended hair flickers in the reflection on the water, not in the scene itself.',
		votes: 64,
		comments: 9,
		status: 'planned'
	},
	{
		kind: 'idea',
		title: 'Group notices in their own tab',
		body: 'Group notices drown in the IM list; a tab of their own would help.',
		votes: 31,
		comments: 5,
		status: 'new'
	},
	{
		kind: 'problem',
		title: 'Search results lose my place when I open one',
		body: 'I open a place, close it, and the list starts again from the top.',
		votes: 14,
		comments: 1,
		status: 'new'
	},
	{
		kind: 'problem',
		title: 'Loading a saved outfit leaves one shoe behind',
		body: 'The left shoe of the outfit before stays on, about one time in five.',
		votes: 41,
		comments: 12,
		status: 'working',
		held: true
	},
	{
		kind: 'idea',
		title: 'Remember the camera angle of each place',
		body: 'When I come back to a place I like, start with the view I had there.',
		votes: 19,
		comments: 3,
		status: 'new',
		from: { board: 'github', votes: 5 }
	},
	{
		kind: 'problem',
		title: 'Clock in the top bar is one hour late',
		body: 'Since the end of summer time, the clock shows one hour less than Second Life time.',
		votes: 9,
		comments: 2,
		status: 'fixed'
	},
	{
		kind: 'problem',
		title: 'Uploading a picture turns the colours dull',
		body: 'The same picture looks washed out in Second Life next to the file on my PC.',
		votes: 11,
		comments: 3,
		status: 'new'
	},
	{
		kind: 'problem',
		title: 'Menus open on the wrong screen',
		body: 'With two screens, the menus of a detached window open on the other one.',
		votes: 22,
		comments: 5,
		status: 'review'
	},
	{
		kind: 'problem',
		title: 'Viewer asks to be updated right after an update',
		body: 'It installs the new version, starts, and offers the same version again.',
		votes: 17,
		comments: 4,
		status: 'fixed'
	},
	{
		kind: 'idea',
		title: 'A quiet mode for events',
		body: 'One button that hides messages, sounds and pop-ups while I watch a show.',
		votes: 46,
		comments: 6,
		status: 'planned'
	},
	{
		kind: 'problem',
		title: 'Objects I just built are hard to select',
		body: 'I have to click two or three times before the new object is selected.',
		votes: 8,
		comments: 1,
		status: 'new'
	},
	{
		kind: 'problem',
		title: 'Emoji show as empty squares in profiles',
		body: 'They are fine in chat, but the About text of a profile shows squares.',
		votes: 26,
		comments: 7,
		status: 'planned'
	},
	{
		kind: 'problem',
		title: 'Avatar stays seated after standing up',
		body: 'Other people see me sitting in the air for a few seconds.',
		votes: 13,
		comments: 2,
		status: 'new'
	},
	{
		kind: 'idea',
		title: 'Sort the friends list by last seen',
		body: 'So that people I have not met for months go to the bottom.',
		votes: 23,
		comments: 4,
		status: 'new'
	},
	{
		kind: 'problem',
		title: 'Fans spin up when the viewer is minimised',
		body: 'The PC gets louder when I minimise the viewer than when I use it.',
		votes: 35,
		comments: 10,
		status: 'review'
	},
	{
		kind: 'problem',
		title: 'Zooming in on a 100% rigged dress makes it vanish',
		body: 'Closer than about one metre, the dress is gone and comes back when I move away.',
		votes: 19,
		comments: 3,
		status: 'new'
	},
	{
		kind: 'problem',
		title: '日本語入力の候補が画面の外に出る',
		body: 'チャット欄が画面の下にあると、変換候補の一覧が見えなくなります。',
		votes: 15,
		comments: 2,
		status: 'review'
	},
	{
		kind: 'problem',
		title: 'Mini-map forgets its zoom level',
		body: 'Every time I log in, it goes back to the closest view.',
		votes: 7,
		comments: 0,
		status: 'new'
	}
];

// What moderators find in their queue. The oldest first, as above.
const TO_CHECK: {
	kind: Kind;
	title: string;
	body: string;
	/** From an account of a few days. The others look like a post from above. */
	held?: true;
	/** A moderator already merged it into that one. */
	mergedInto?: string;
}[] = [
	{
		kind: 'problem',
		title: 'A saved outfit leaves one shoe behind',
		body: 'I change my outfit, and the left shoe of the old one is still on my foot.',
		mergedInto: 'Loading a saved outfit leaves one shoe behind'
	},
	{
		kind: 'problem',
		title: 'The sit button does nothing on my sofa',
		body: 'I click on the sofa, then on **Sit**, and I stay standing.\n\nMy friends can sit on it.',
		held: true
	},
	{
		kind: 'idea',
		title: 'Let me hide my own name tag',
		body: 'When I take pictures, my own name is always in the way.',
		held: true
	},
	{
		kind: 'problem',
		title: 'Search results lose my place each time I open one',
		body: 'I go back to the list and I am at the top again. With two hundred shops, it takes ages.'
	},
	{
		kind: 'idea',
		title: 'Remember the camera angle of every place',
		body: 'I set the camera for my shop every morning. It could come back by itself.'
	}
];

/** The way of a post to its status. */
const WAYS: Record<Status, Status[]> = {
	new: [],
	review: ['review'],
	planned: ['review', 'planned'],
	working: ['review', 'planned', 'working'],
	fixed: ['review', 'planned', 'working', 'fixed'],
	released: ['review', 'planned', 'working', 'fixed', 'released'],
	declined: ['review', 'declined']
};

const AUTHORS = ['nova.wren', 'juniper.vale', 'orin.moss', 'lumi.hart', 'sora.finch', 'ember.lake'];
/** Someone with an account of three days. */
const NEWCOMER = 'robin.newleaf';
/** Someone of the team, who answers the most talked about posts. */
export const TEAM = 'kai.lumen';
const COMMENTS: Record<Kind, { said: string[]; team: string }> = {
	problem: {
		said: [
			'Same here, on Windows 11.',
			'It started for me two weeks ago. Before that, everything was fine.',
			'I have it too, but only in crowded places.\n\nAt home it never happens.',
			'Happens on Linux too, about once an hour.',
			'A relog helps for a while, then it comes back.',
			'Thank you for reporting it, I thought it was my computer!',
			'Not on my laptop, but every day on my big screen.'
		],
		team: 'Thanks for all the details! We can make it happen here too, so we know where to look.'
	},
	idea: {
		said: [
			'Yes please! I would use it every day.',
			'I would use it before every event.',
			'It would help me a lot: I have too many of them to remember.',
			'Could it be off by default? Some of us like it the way it is.',
			'That is the one thing I miss from my old viewer.',
			'A small button would be enough for me.'
		],
		team: 'We like it. Would a first simple version already help you?'
	}
};

// The wall of the team. The oldest first, as above.
const TEAMMATES = {
	'vesper.oak': 'qa',
	'tilda.reed': 'community',
	'marlow.pine': 'moderator'
} as const satisfies Record<string, Role>;
type Teammate = keyof typeof TEAMMATES | typeof TEAM;
const FEED: {
	by: Teammate;
	body: string;
	/** So many hours ago. */
	ago: number;
	pinned?: true;
	/** The title of the post of the hub it is about. */
	about?: string;
	likes?: Teammate[];
	comments?: { by: Teammate; body: string }[];
}[] = [
	{
		by: 'tilda.reed',
		body: 'Hello everyone! This wall is for us: say here **what you are working on**, even in one line.\n\nWhat we decide about a problem still goes on its page, so that people can read it.',
		ago: 190,
		pinned: true,
		likes: [TEAM, 'vesper.oak', 'marlow.pine', 'tilda.reed'],
		comments: [{ by: 'marlow.pine', body: 'Good idea, I never know who does what.' }]
	},
	{
		by: 'marlow.pine',
		body: 'I am sorting the posts of the weekend. Two people say the same thing about the search, I am asking them for details.',
		ago: 74,
		likes: ['tilda.reed']
	},
	{
		by: TEAM,
		body: 'Back on the outfits. I can make it happen here now: the shoe stays when the new outfit has none.\n\n- The fix is written\n- I am checking it with old outfits today',
		ago: 51,
		about: 'Loading a saved outfit leaves one shoe behind',
		likes: ['vesper.oak', 'tilda.reed'],
		comments: [
			{ by: 'vesper.oak', body: 'I have outfits from 2012, if you want to try with those.' },
			{ by: TEAM, body: 'Yes please, @vesper.oak! The older the better.' },
			{ by: 'vesper.oak', body: 'Three of them are on their way.' },
			{ by: 'marlow.pine', body: 'Someone in the comments says it also happens with gloves.' },
			{ by: TEAM, body: 'It is the same cause, so the same fix.' },
			{ by: 'tilda.reed', body: 'Tell me when it is out, I will answer everyone at once.' }
		]
	},
	{
		by: 'vesper.oak',
		body: 'Trying the beta on my old laptop this evening. Everything starts, I am writing down what is slow.',
		ago: 28,
		likes: [TEAM],
		comments: [{ by: TEAM, body: 'Thank you! Please note the size of your screen too.' }]
	},
	{
		by: 'tilda.reed',
		body: 'I am writing the news of the next version. @kai.lumen, may I say that the 360° pictures are coming, or is it too early?',
		ago: 7,
		comments: [
			{ by: TEAM, body: 'A little too early. Next week I will know.' },
			{ by: 'tilda.reed', body: 'Then I keep it for the one after.' }
		]
	},
	{
		by: 'marlow.pine',
		body: 'Away until Monday. The queue is empty, enjoy it while it lasts.',
		ago: 2,
		likes: ['vesper.oak', TEAM]
	}
];
const VOTERS = Math.max(...POSTS.map((made) => made.votes));
const HOUR = 3_600_000;

/** The people of the made-up posts: nobody signs in without an avatar. */
const nobody = isNull(person.avatarKey);

/** Does nothing when the database already has this edition of them. */
export async function fillWithMadeUpPosts(db: Database): Promise<void> {
	await db.transaction(async (step) => {
		const name = 'made-up-posts';
		const edition = eq(setting.value, EDITION);
		if ((await step.$count(setting, and(eq(setting.name, name), edition))) > 0) return;
		await step
			.insert(setting)
			.values({ name, value: EDITION })
			.onConflictDoUpdate({ target: setting.name, set: { value: EDITION, updatedAt: new Date() } });
		// What a person posted on the test site stays.
		const them = step.select({ id: person.id }).from(person).where(nobody);
		// Those from before the hub have no author. One that really came with the import has its number.
		const brought = and(isNotNull(post.source), isNull(post.sourceNumber));
		await step.delete(post).where(or(inArray(post.authorId, them), brought));
		await step.delete(feedPost).where(inArray(feedPost.authorId, them));
		await step.delete(feedComment).where(inArray(feedComment.authorId, them));
		await step.delete(task).where(inArray(task.authorId, them));
		await step.delete(epic).where(inArray(epic.authorId, them));
		await step.delete(test).where(inArray(test.authorId, them));
		await step.delete(blogPost).where(inArray(blogPost.madeBy, them));
		await step.delete(person).where(nobody);

		const usernames = [
			...AUTHORS,
			...Array.from({ length: VOTERS }, (_, index) => `resident.${String(index + 1)}`)
		];
		const people = await step
			.insert(person)
			.values(usernames.map((username) => ({ username })))
			.returning({ id: person.id });
		const [team] = await step
			.insert(person)
			.values({ username: TEAM, role: 'developer' })
			.returning({ id: person.id });
		const authors = people.slice(0, AUTHORS.length);
		const voters = people.slice(AUTHORS.length);
		const now = Date.now();
		const postedAt = (index: number) => now - (POSTS.length - index) * 19 * HOUR;

		const posts = await step
			.insert(post)
			.values(
				POSTS.map((made, index) => ({
					kind: made.kind,
					title: made.title,
					body: made.body,
					...wordsToKeep(made.title, made.body),
					status: made.status,
					releasedIn: made.releasedIn,
					authorId: made.from ? null : authors[index % authors.length]?.id,
					source: made.from?.board,
					oldVotes: made.from?.votes,
					createdAt: new Date(postedAt(index))
				}))
			)
			.returning({ id: post.id });

		await step.insert(vote).values(
			posts.flatMap(({ id: postId }, index) => {
				const { votes = 0, from } = POSTS[index] ?? {};
				// Not always the same people, so that the numbers do not hide a mistake.
				return Array.from({ length: votes - (from?.votes ?? 0) }, (_, turn) => ({
					postId,
					personId: voters[(turn + index * 7) % voters.length]?.id ?? ''
				}));
			})
		);
		await step.insert(postStep).values(
			posts.flatMap(({ id: postId }, index) => {
				const made = POSTS[index];
				const way = WAYS[made?.status ?? 'new'];
				const updates = made?.updates ?? [];
				const mark = 'beta' as const;
				// The updates come with the work, before it is fixed.
				const working = way.indexOf('working') + 1;
				const steps = [
					...way.slice(0, working || way.length).map((status) => ({
						status,
						text: status === 'declined' ? made?.whyNot : null,
						releasedIn: null
					})),
					...updates.map((text) => ({ status: null, text, releasedIn: null })),
					...way.slice(working || way.length).map((status) => ({
						status,
						text: null,
						releasedIn: status === 'released' ? made?.releasedIn : null
					})),
					...(made?.beta ? [{ status: null, text: 'In the beta.', releasedIn: null, mark }] : [])
				];
				const between = (now - postedAt(index)) / (steps.length + 1);
				return steps.map((one, turn) => ({
					...one,
					postId,
					personId: team?.id,
					createdAt: new Date(postedAt(index) + (turn + 1) * between)
				}));
			})
		);
		const lately = { personId: team?.id, createdAt: new Date(now - 30 * HOUR) };
		await step.insert(work).values(
			posts.flatMap(({ id: postId }, index): (typeof work.$inferInsert)[] => {
				const { held, matters: why } = POSTS[index] ?? {};
				return [
					...(held ? [{ ...lately, postId, what: 'taken' as const, aboutId: team?.id }] : []),
					...(why ? [{ ...lately, postId, what: 'highlighted' as const, why }] : [])
				];
			})
		);
		await step.insert(comment).values(
			posts.flatMap(({ id: postId }, index) => {
				const { question, comments = 0, from } = POSTS[index] ?? {};
				// The question and its answers count too.
				const total = comments - (question ? question.answers.length + 1 : 0);
				const { said, team: answer } = COMMENTS[POSTS[index]?.kind ?? 'problem'];
				const between = (now - postedAt(index)) / (total + 1);
				return Array.from({ length: total }, (_, turn) => {
					const fromTeam = total > 8 && turn === total - 3;
					// The last two were written here.
					const source = turn < total - 2 ? from?.board : undefined;
					const author = fromTeam ? team : people[(turn * 5 + index) % people.length];
					return {
						postId,
						authorId: source ? null : author?.id,
						source,
						byTeam: source && fromTeam,
						body: fromTeam ? answer : (said[(turn + index) % said.length] ?? ''),
						createdAt: new Date(postedAt(index) + (turn + 1) * between)
					};
				});
			})
		);

		for (const [index, { question }] of POSTS.entries()) {
			const postId = posts[index]?.id;
			if (!question || !postId) continue;
			const askedAt = postedAt(index) + 0.8 * (now - postedAt(index));
			const [asked] = await step
				.insert(comment)
				.values({
					postId,
					authorId: team?.id,
					body: question.asked,
					question: true,
					createdAt: new Date(askedAt)
				})
				.returning({ id: comment.id });
			await step.insert(comment).values(
				question.answers.map((body, turn) => ({
					postId,
					authorId: people[(turn * 11 + index) % people.length]?.id,
					body,
					answerTo: asked?.id,
					helpedAt: question.helped && turn === 1 ? new Date(now - HOUR) : null,
					createdAt: new Date(askedAt + (turn + 1) * HOUR)
				}))
			);
		}

		await addMadeUpTasks(step, team?.id ?? '', now);
		await addMadeUpArchive(step, now);

		const [newcomer] = await step
			.insert(person)
			.values({
				username: NEWCOMER,
				born: new Date(now - 72 * HOUR).toISOString().slice(0, 10),
				paymentInfo: false
			})
			.returning({ id: person.id });
		for (const [index, { kind, title, body, held, mergedInto }] of TO_CHECK.entries()) {
			const author = held ? newcomer : authors[index % authors.length];
			const details = { kind, title, body, steps: '', viewer: '', why: '' };
			const id = await addPost(step, author?.id ?? '', details, [], { held });
			const createdAt = new Date(now - (TO_CHECK.length - index) * 2 * HOUR);
			await step.update(post).set({ createdAt }).where(eq(post.id, id));
			const [into] = await step
				.select({ id: post.id })
				.from(post)
				.where(eq(post.title, mergedInto ?? ''));
			if (into && team)
				await mergePosts(step, { id: team.id, rights: rightsOf('developer') }, id, into.id);
		}

		const teammates = await step
			.insert(person)
			.values(Object.entries(TEAMMATES).map(([username, role]) => ({ username, role })))
			.returning({ id: person.id, username: person.username });
		const idOf = (name: Teammate) =>
			name === TEAM ? team?.id : teammates.find(({ username }) => username === name)?.id;
		await addMadeUpArticles(step, idOf('tilda.reed') ?? '', now);
		for (const { by, body, ago, pinned, about, likes = [], comments = [] } of FEED) {
			const createdAt = new Date(now - ago * HOUR);
			const later = (turn: number, of: number) =>
				new Date(createdAt.getTime() + ((turn + 1) * ago * HOUR) / (of + 1));
			const [made] = await step
				.insert(feedPost)
				.values({
					authorId: idOf(by),
					body,
					postId: posts[POSTS.findIndex(({ title }) => title === about)]?.id,
					pinnedAt: pinned && createdAt,
					createdAt
				})
				.returning({ id: feedPost.id });
			if (!made) continue;
			const on = { feedPostId: made.id };
			if (likes.length > 0)
				await step.insert(feedLike).values(
					likes.map((name, turn) => ({
						...on,
						personId: idOf(name) ?? '',
						createdAt: later(turn, likes.length)
					}))
				);
			if (comments.length > 0)
				await step.insert(feedComment).values(
					comments.map((one, turn) => ({
						...on,
						authorId: idOf(one.by),
						body: one.body,
						createdAt: later(turn, comments.length)
					}))
				);
		}

		await addMadeUpTests(step, now);
		const problem = posts[POSTS.findIndex(({ title }) => title.startsWith('Inventory window'))];
		await fillWithMadeUpCrashes(step, team?.id, problem?.id, now);
	});
}
