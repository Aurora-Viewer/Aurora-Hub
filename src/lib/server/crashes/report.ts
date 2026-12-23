// The text the viewer makes of a crash (docs/BUG_REPORTING.md of Aurora Viewer, "Crash reports"). Anyone
// can send anything to the hub, so nothing is kept because it was sent: each line is read again, and
// only what the viewer can write is written again. A line that is not known is dropped.

const MARKER = '<!-- aurora-crash v1 -->';
/** What GitHub's crash triage adds under it. */
const TRIAGE = '<!-- crash-triage:start -->';

const number = '\\d{1,12}';
/** A name of a system, of a processor or of a graphics card: signs that say nothing in a page. */
const name = (longest: number) => new RegExp(`^[A-Za-z0-9 ._()\\-,+/]{1,${String(longest)}}$`);
/** Words of the viewer, that change from one version to the next. */
const words = (longest: number, start = '') =>
	new RegExp(`^(?=.{1,${String(longest)}}$)${start}[A-Za-z0-9 .,;:()[\\]/+%'_\u00b7\u2026-]*$`);
const layers = /^(?=.{1,900}$)VK_LAYER_\w{1,39}(,VK_LAYER_\w{1,39})*$/;

/** The rows of the first table, in the viewer's order, and what each can say. */
const ROWS = {
	Version: /^\d{1,4}\.\d{1,4}\.\d{1,4}([-+][0-9A-Za-z.+-]{1,30})?$/,
	Commit: /^[\w.+-]{1,40}$/,
	Build: /^[\w.+-]{1,16}$/,
	Crash:
		/^(Rust panic|Out of memory \(\d{1,20} bytes\)|Native exception 0x[0-9A-F]{8}|Native signal SIG(SEGV|BUS|ILL|FPE|ABRT) \(\d{1,3}\)|Window refused by the graphics driver|Startup or event loop failure|GPU device lost( at startup)?|GPU not responding|Freeze|Unexpected shutdown)$/,
	'Risk factors': /^[A-Za-z0-9 ._()\-,+/:%\u00b7]{1,400}$/,
	Thread: /^[a-z-]{1,40} \(the session was ended\)$/,
	'Exit code': /^0x[0-9A-F]{8}( \([A-Za-z0-9 ,:()+]{1,80}\))?$/,
	'Session duration': new RegExp(`^${number} s( \\(last sign of life\\))?$`),
	'End of session': words(160, '(not seen: |seen in the kernel log: )'),
	Window:
		/^(never shown|answering until the end|not answering for the last \d{1,12} s|answering again \d{1,12} s before the end, after not answering for about \d{1,12} s)$/,
	'Startup step':
		/^(before the renderer|opening the graphics card|making the render pipelines( \(\d{1,9} of about \d{1,9}\))?|renderer ready, no frame shown yet)$/,
	System: name(120),
	CPU: name(120),
	'PC memory total (MB)': new RegExp(`^${number}$`),
	GPU: name(160),
	'GPU notice': name(320),
	'GPU descriptors': name(160),
	'GPU device lost': /^yes \(driver reset or GPU removed\)$/,
	'GPU work at the loss': words(400, '(nothing submitted yet|last submission frame )'),
	'GPU work at the later losses': words(1600, 'loss \\d+: '),
	'Open files at the loss': /^\d{1,12} of (\d{1,12}|unknown) \([A-Za-z0-9 ,-]{0,200}\)$/,
	'Driver fault report': words(300),
	'GPU pass at the first loss': words(200),
	'GPU errors': words(900),
	'GPU not responding': words(400, 'noticed after \\d+ s'),
	'GPU recoveries': words(300, '\\d+: at '),
	'Renderer restarts that failed': words(900, '\\d+ \\(\\d+ gave up\\): '),
	'Overlay hooks': words(900),
	'Overlay hooks at GPU loss': words(900),
	'Vulkan layers installed': layers,
	'Vulkan layers eligible (known ones)': layers,
	'OS GPU reset records': words(900, '(not collected|collected( \\((partial|incomplete)\\))?): '),
	'XR runtime': words(120),
	'Stack walk': /^(finished|(cut short|stopped early): [a-z :-]{1,80})$/,
	'Demo session': /^yes$/
} satisfies Record<string, RegExp>;
export type Row = keyof typeof ROWS;
const ROW_NAMES = Object.keys(ROWS) as Row[];

export const EFFECTS = 'Effects on (graphics switches)';
const OPTIONS = 'Graphics options (switches on, levels; fractions in hundredths)';

/** What the viewer noted every few seconds: the rows of the two tables of its state. */
const STATES = [
	'Screen',
	'Frame rate',
	'Frame time (ms)',
	'Window size',
	'Graphics preset',
	'Memory (MB)',
	'Memory committed by the viewer (MB)',
	"Of it, by the viewer's own allocator (MB)",
	'Mesh assets in memory (count / MB / MB nothing uses any more)',
	'PC memory available / total (MB)',
	'PC memory committed by all programs / limit (MB)',
	'Video memory used / budget (MB)',
	'Video memory set aside for the integrated GPU, used / budget (MB)',
	'Video memory the integrated GPU shares with the PC, used / budget (MB)',
	'Video memory left out of the sum, used / budget (MB)',
	'Video memory headroom, tightest in 60 s (MB)',
	'Texture memory pressure',
	'Objects',
	'Avatars',
	'Regions',
	'Swapchain recreations in 10 s (up to a GPU loss)',
	'Window images timed out, 1 s each (in 10 s / since the start)',
	'Window state',
	EFFECTS,
	OPTIONS,
	'Last GPU frame time (ms)',
	'Longest GPU frame in 10 s (ms, up to a GPU loss)',
	'Heaviest pass of that frame',
	'Ambient occlusion / contact shadows of that frame (ms)',
	'Ray-traced passes of that frame, reflections aside (ms)',
	'Heaviest pass of the last frame',
	'Texture uploads since the previous note (count / MB)',
	'Largest upload of one frame (MB)',
	'Seconds since the login began',
	'Seconds in the world (absent while loading)',
	'Seconds since the region changed',
	'GPU loss: reason given by wgpu',
	'GPU loss: what the message is about',
	'GPU loss: first seen by',
	'GPU held the render thread past 2 s, longest (ms)',
	'Other Aurora viewers on this card (count / in front)',
	'Card memory in use by all programs (MB)',
	'Card memory in use by other programs (MB)',
	'Still loading (textures in flight / awaiting upload / geometry)',
	'Web page plugins running (count / seconds since the newest and the oldest started)'
];

const VALUES = [
	...[
		'yes',
		'no',
		'unknown',
		'other',
		'none',
		'device-lost',
		'out-of-memory',
		'timeout',
		'callback'
	],
	...['wait', 'start', 'demo', 'login', 'loading', 'world'],
	...['potato', 'low', 'medium', 'high', 'deluxe', 'custom'],
	...[
		'shadows_depth',
		'effects',
		'terrain_sky',
		'objects',
		'water',
		'transparent',
		'weather',
		'post'
	],
	...['focused', 'background', 'minimized', 'occluded'],
	'unexpected Vulkan result (code not kept by wgpu-hal)',
	'not counted yet'
];
/** Up to three numbers. */
const NUMBERS = /^-?[\d.]{1,12}([/x]-?[\d.]{1,12}){0,2}$/;
/** Settings that are on, each with its level: "shadows3,ao-gtao2". Those of a new version are taken too. */
const SETTINGS = /^[a-z][a-z-]{0,29}\d{0,12}(,[a-z][a-z-]{0,29}\d{0,12})*$/;

const isState = (label: string, value: string) =>
	NUMBERS.test(value) ||
	VALUES.includes(value) ||
	((label === EFFECTS || label === OPTIONS) && SETTINGS.test(value));

const LOCATION = /^Location: `((?!\/)[A-Za-z0-9_./-]{1,200}:\d{1,9}:\d{1,9})`$/;
const OS_ERROR = /^OS error: `(-?\d{1,10}(?: \([A-Za-z0-9]{1,40}\))?)`$/;
const STACK = /^Stack(?: \((main|aurora-render) thread\))?$/;
const FRAME = /^\d\d (?:\?|[A-Za-z0-9_.-]{1,64}\+0x[0-9a-fA-F]{1,16})$/;
const MODULE = /^[A-Za-z0-9_.-]{1,64}(?: id=[0-9A-F]{1,64})?(?: code=[0-9A-Fa-f]{1,64})?$/;
const KINDS_OF_LINE =
	'(?:Rust panic|native exception|GPU validation error|out of memory|GPU device lost|window frozen|texture memory pressure|overlay hook loaded|timeout|connection failure|asset decoding|resource unavailable|access denied|additional diagnostic)';
const WARNING = new RegExp(
	`^(?:-\\d{1,5} s \\| )?(?:ERROR|WARN) \\| (?=[^ ]{1,80} )[a-z0-9_]+(?:::[a-z0-9_]+)* \\| ${KINDS_OF_LINE}(?:; ${KINDS_OF_LINE})*(?: \\(x\\d{1,9}\\))?$`
);

/** The most lines the viewer writes of each. */
const MOST = { stacks: 2, frames: 40, modules: 80, warnings: 20 };

export interface Stack {
	/** None for the one that says most. */
	thread: string | undefined;
	frames: string[];
}

export interface CrashReport {
	rows: Partial<Record<Row, string>>;
	/** Where a panic was, in the sources: "crates/aurora-net/src/lib.rs:12:5". */
	location: string | undefined;
	osError: string | undefined;
	stacks: Stack[];
	modules: string[];
	last: Map<string, string>;
	/** Where it was different when the graphics card was lost. */
	atLoss: Map<string, string>;
	warnings: string[];
}

const PEOPLE = [
	// The folder of someone, up to the end: a name can have spaces.
	/[\\/](?:users|home|documents and settings|media|volumes)[\\/][^|`]*?(?= ?[|`]|$)/gi,
	/(?<![\w.+%-])[\w.+%-]+@[\w-]+(?:\.[\w-]+)*/g,
	// Not after "driver": the versions of drivers for Windows look the same.
	/(?<!driver [^,|]{0,40})(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\w.]*\d)/g,
	// With a digit at least: "de::be" is a place in the sources.
	/(?<![\w:])(?=[0-9a-f:]*\d)(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{1,4}(?![\w:])/gi
];

/**
 * The second net: the viewer leaves out folders, e-mails and addresses of the network already, and so
 * does what is read here. What still looks like one is taken away before anything else.
 */
export const withoutPeople = (line: string): string =>
	PEOPLE.reduce((left, one) => left.replace(one, '[removed]'), line);

/** No line of the viewer is as long. */
const LONGEST_LINE = 2500;

/** What the viewer sent, or nothing when it is no crash report. */
export function readReport(sent: string): CrashReport | undefined {
	const start = sent.indexOf(MARKER);
	if (start < 0) return undefined;
	const [text = ''] = sent.slice(start).split(TRIAGE);

	const report: CrashReport = {
		rows: {},
		location: undefined,
		osError: undefined,
		stacks: [],
		modules: [],
		last: new Map(),
		atLoss: new Map(),
		warnings: []
	};
	/** What the lines that come are, once it is known. */
	let take: ((line: string) => void) | undefined = (line) => {
		const [, label, value = ''] = /^\| ([^|]+) \| ([^|]+) \|$/.exec(line) ?? [];
		const row = ROW_NAMES.find((one) => one === label);
		if (row && ROWS[row].test(value)) report.rows[row] ??= value;
	};
	const lines = (into: string[], most: number, shape: RegExp) => (line: string) => {
		if (into.length < most && shape.test(line)) into.push(line);
	};
	const state = (into: Map<string, string>) => (line: string) => {
		const [, label = '', value = ''] = /^\| ([^|]+) \| ([^|]+) \|$/.exec(line) ?? [];
		if (STATES.includes(label) && !into.has(label) && isState(label, value)) into.set(label, value);
	};
	const open = (title: string) => {
		const stack = STACK.exec(title);
		if (stack) {
			const [, thread] = stack;
			if (report.stacks.length >= MOST.stacks) return undefined;
			if (report.stacks.some((one) => one.thread === thread)) return undefined;
			const frames: string[] = [];
			report.stacks.push({ thread, frames });
			return lines(frames, MOST.frames, FRAME);
		}
		switch (title) {
			case 'Rust panic':
				return (line: string) => {
					report.location ??= LOCATION.exec(line)?.[1];
					report.osError ??= OS_ERROR.exec(line)?.[1];
				};
			case 'Modules':
				return lines(report.modules, MOST.modules, MODULE);
			case 'Last state':
				return state(report.last);
			case 'State at the GPU loss':
				return state(report.atLoss);
			case 'Recent warnings and errors':
				return lines(report.warnings, MOST.warnings, WARNING);
			default:
				return undefined;
		}
	};
	for (const line of text.split('\n')) {
		if (line.length > LONGEST_LINE) continue;
		const said = withoutPeople(line.trimEnd());
		if (said.startsWith('### ')) take = open(said.slice(4));
		else take?.(said);
	}
	return report.rows.Version && report.rows.Crash ? report : undefined;
}

const table = (rows: Iterable<[string, string]>) =>
	[...rows].map(([label, value]) => `| ${label} | ${value} |`);

function writeSections(report: CrashReport): [title: string, lines: string[]][] {
	const fence = (inside: string[]) => ['```text', ...inside, '```'];
	const { location, osError, stacks, modules, last, atLoss, warnings } = report;
	const all: [string, string[]][] = [
		[
			'Rust panic',
			[
				...(location ? [`Location: \`${location}\``] : []),
				...(osError ? [`OS error: \`${osError}\``] : [])
			]
		],
		...stacks.map(({ thread, frames }): [string, string[]] => [
			thread ? `Stack (${thread} thread)` : 'Stack',
			frames.length > 0 ? fence(frames) : []
		]),
		['Modules', modules.length > 0 ? fence(modules) : []],
		['Last state', table(last)],
		['State at the GPU loss', table(atLoss)],
		['Recent warnings and errors', warnings.length > 0 ? fence(warnings) : []]
	];
	return all.filter(([, lines]) => lines.length > 0);
}

const readRows = (report: CrashReport) =>
	ROW_NAMES.flatMap((row): [string, string][] => {
		const value = report.rows[row];
		return value ? [[row, value]] : [];
	});

/** The same report again, with nothing in it that was not read. Reading it gives the same report. */
export function writeReport(report: CrashReport): string {
	return [
		MARKER,
		...table(readRows(report)),
		...writeSections(report).flatMap(([title, lines]) => ['', `### ${title}`, ...lines])
	].join('\n');
}

/** A report for the page: where the program was, then all the rest, without the signs of a table. */
export function showReport(report: CrashReport): { stack: string; details: string } {
	const plain = (rows: Iterable<[string, string]>) =>
		[...rows].map(([label, value]) => `${label}: ${value}`);
	const { location, osError, stacks, modules, last, atLoss, warnings } = report;
	const said = (parts: [title: string, lines: string[]][]) =>
		parts
			.filter(([, lines]) => lines.length > 0)
			.map(([title, lines]) => [...(title ? [title] : []), ...lines].join('\n'))
			.join('\n\n');
	return {
		stack: said(stacks.map(({ thread, frames }) => [thread ? `${thread} thread` : '', frames])),
		details: said([
			['', plain(readRows(report))],
			[
				'Rust panic',
				[
					...(location ? [`Location: ${location}`] : []),
					...(osError ? [`OS error: ${osError}`] : [])
				]
			],
			['State at the GPU loss', plain(atLoss)],
			['Last state', plain(last)],
			['Recent warnings and errors', warnings],
			['Modules', modules]
		])
	};
}
