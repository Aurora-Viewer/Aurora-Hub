import type { ArchivedEntry } from '../../archive.ts';
import type { Database } from './index.ts';
import { archivedTask } from './schema.ts';

// The archive of a PC and of the test site. Its numbers are far above those of the real list, so that one
// can try a real import there.

type MadeUp = Pick<ArchivedEntry, 'title' | 'column'> &
	Partial<Pick<ArchivedEntry, 'body' | 'priority' | 'labels' | 'epic' | 'links' | 'comments'>>;

const FIRST = 80_001;
const HOUR = 3_600_000;

/** As long as the longest ones of the real list, with what is hard to show. */
const LONG = [
	'Everything that was tried is here, so that nobody tries it again.',
	'',
	`- The notes are in \`${'notes/of/every/evening/'.repeat(9)}the-last-one.txt\`.`,
	'- Someone typed <script>alert(1)</script> in the field, and it stayed a text.',
	'',
	'```',
	'keep = whole',
	'cut  = never',
	'```',
	'',
	...Array.from(
		{ length: 120 },
		(_, turn) =>
			`Evening ${String(turn + 1)}: the lanterns were lit one after the other, and each of them was written down with its colour, its place on the wall and how long it took.`
	)
].join('\n');

const ENTRIES: MadeUp[] = [
	{
		title: 'Load the nearest textures first after a teleport',
		column: 'check',
		priority: 'urgent',
		labels: ['performance', 'render'],
		epic: 'Faster arrivals',
		links: [FIRST + 1, 79_530],
		body: 'After a teleport, everything around starts to load at once, and what stands right in front of you can come last. The nearest and the largest on screen now come first.\n\nDone when:\n\n- what is within 20 m is sharp before the rest, in a crowd too;\n- turning the camera changes what comes next.',
		comments: [
			{
				at: '2026-12-14T10:00:00.000Z',
				body: 'Merged. It still needs a look with a **big** crowd.'
			},
			{
				at: '2026-12-16T18:30:00.000Z',
				body: 'Tried with 40 avatars around: the faces come first.'
			}
		]
	},
	{
		title: 'Show how far a download is, in the corner of the map',
		column: 'backlog',
		labels: ['ui', 'world'],
		epic: 'Faster arrivals'
	},
	{ title: 'Keep the long notes whole', column: 'backlog', labels: ['docs'], body: LONG },
	{
		title: 'Remember which folders were open in the inventory',
		column: 'backlog',
		priority: 'high'
	},
	{ title: 'Group notices keep their attachments after a relog', column: 'todo', labels: ['chat'] },
	{ title: 'Say why a landmark cannot be opened', column: 'todo', labels: ['ui', 'world'] },
	{ title: 'Let the mini-map turn with the camera', column: 'backlog', labels: ['world'] },
	{
		title: 'A long object name no longer covers the buttons',
		column: 'check',
		labels: ['fix', 'ui']
	},
	{ title: 'Check on the grid: voices stay in place when someone sits', column: 'check' },
	{ title: 'Try a softer shadow under avatars that sit', column: 'backlog', labels: ['render'] },
	{ title: 'Sort the friends list by who was here last', column: 'backlog' },
	{
		title: 'Keep the chat open when the window loses focus',
		column: 'doing',
		labels: ['chat', 'fix']
	},
	{
		title: 'Check on the grid: snapshots keep the colours of the sky',
		column: 'check',
		epic: 'Photos worth sharing'
	},
	{
		title: 'Name the saved positions of the camera',
		column: 'backlog',
		epic: 'Photos worth sharing'
	},
	{ title: 'Count the scripts of an outfit before it is worn', column: 'backlog' },
	{
		title: 'Warn before a folder of a thousand things is deleted',
		column: 'todo',
		priority: 'high'
	},
	{ title: 'Read the notecards without opening a window for each', column: 'backlog' },
	{
		title: 'Keep the volume of each voice for the next time',
		column: 'doing',
		labels: ['audio-voice']
	},
	{
		title: 'Check on the grid: the grass follows the wind again',
		column: 'check',
		priority: 'low'
	},
	{ title: 'Mute the gestures of a crowd in one press', column: 'backlog', labels: ['chat'] },
	{
		title: 'Show the time of the region beside the one of the PC',
		column: 'backlog',
		labels: ['ui']
	},
	{
		title: 'Measure the first minute after the sign-in',
		column: 'backlog',
		labels: ['performance']
	},
	{ title: 'Write down how the sky is drawn', column: 'backlog', labels: ['docs'] },
	{ title: 'Find out why some fountains never stop', column: 'todo', labels: ['network'] }
];

export async function addMadeUpArchive(step: Database, now: number): Promise<void> {
	await step
		.insert(archivedTask)
		.values(
			ENTRIES.map((made, turn) => ({
				number: FIRST + turn,
				body: '',
				...made,
				writtenAt: new Date(now - (ENTRIES.length - turn) * 31 * HOUR)
			}))
		)
		.onConflictDoNothing();
}
