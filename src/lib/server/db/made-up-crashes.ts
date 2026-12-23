import { like } from 'drizzle-orm';
import { COUNTED, type CrashDecision } from '../../crashes.ts';
import { sortReport } from '../crashes/arrive.ts';
import { readReport, type Row } from '../crashes/report.ts';
import type { Database } from './index.ts';
import { crash, crashCount, crashDecision, crashReport } from './schema.ts';

// Made-up crashes, for src/lib/server/db/made-up.ts. Nothing here ever happened: never copy a real
// report into this file.

const DAY = 24 * 60 * 60 * 1000;
/** What tells them apart from the real ones of the test site. */
const MADE_UP = 'made-up ';
/** The reports that are still there. The others were counted, and then they were too old. */
const KEPT = 9;
/** Enough for each version, card and system to have its turn. */
const TURNS = 12;

const CARDS = {
	rtx40: 'NVIDIA GeForce RTX 4070 (Vulkan, driver NVIDIA 581.57)',
	rtx40ti: 'NVIDIA GeForce RTX 4060 Ti (Vulkan, driver NVIDIA 581.57)',
	rtx30: 'NVIDIA GeForce RTX 3060 (Vulkan, driver NVIDIA 576.88)',
	rx7000: 'AMD Radeon RX 7800 XT (Vulkan, driver AMD proprietary driver 26.10.2 (LLPC))',
	rx6000: 'AMD Radeon RX 6600 (Vulkan, driver AMD proprietary driver 26.9.1 (LLPC))',
	iris: 'Intel(R) Iris(R) Xe Graphics (Vulkan, driver Intel Corporation 32.0.101.6737)',
	apple: 'Apple M2 Pro (Metal)'
};
const SYSTEMS = {
	win11: 'Windows 11 Pro (26200, x86_64)',
	win10: 'Windows 10 Home (19045, x86_64)',
	linux: 'Linux, Fedora Linux 43 (6.17.4, x86_64)',
	mac: 'macOS 26.1 (25B78, aarch64)'
};
const SETTINGS = [
	'shadows3,contact-shadows,ao-gtao2,aa-smaa',
	'shadows2,ao-gtao2,aa-smaa,water-reflections',
	'shadows3,contact-shadows,ao-gtao2,aa-taa'
];

interface MadeUpCrash {
	crash: string;
	/** All those that were counted. */
	reports: number;
	/** How many days ago the first one and the last one came. */
	from: number;
	to: number;
	/** The first one is the most frequent. */
	versions: string[];
	cards: (keyof typeof CARDS)[];
	systems: (keyof typeof SYSTEMS)[];
	rows?: Partial<Record<Row, string>>;
	location?: string;
	stack?: string[];
	/** The AI already gave it a title, and says what it looks like. */
	ai?: [title: string, says: string];
	decided?: { what: CrashDecision; text?: string; toProblem?: boolean };
}

const HANG = (seconds: number) =>
	`last submission frame 601, 1.${String(seconds)} s before, not finished, frame 599 finished 1.${String(seconds + 2)} s before, a hang (the driver reset the card while that frame ran)`;

const CRASHES: MadeUpCrash[] = [
	{
		crash: 'GPU device lost',
		reports: 214,
		from: 41,
		to: 0.1,
		versions: ['0.9.16', '0.9.15', '0.9.14', '0.9.17-beta.1'],
		cards: ['rtx40', 'rtx40ti'],
		systems: ['win11', 'win10'],
		rows: {
			'GPU work at the loss': HANG(101),
			'GPU pass at the first loss': 'the ray-traced passes [ray-traced]'
		},
		ai: [
			'The driver resets the graphics card during ray tracing',
			'All the reports stop in the ray-traced passes, on one generation of cards.'
		]
	},
	{
		crash: 'Freeze',
		reports: 96,
		from: 33,
		to: 0.4,
		versions: ['0.9.16', '0.9.15', '0.9.14'],
		cards: ['rx6000', 'rtx30', 'iris'],
		systems: ['win11', 'win10', 'linux'],
		stack: ['ntdll+0xa0d24', 'aurora_viewer+0x1c40e2a', 'aurora_viewer+0x1c3f771'],
		ai: [
			'The window stops while a big inventory folder opens',
			'The reports stop at the same place in the viewer, on every kind of card.'
		],
		decided: { what: 'linked', toProblem: true }
	},
	{
		crash: 'Unexpected shutdown',
		reports: 71,
		from: 40,
		to: 1.2,
		versions: ['0.9.15', '0.9.16', '0.9.14', '0.9.13'],
		cards: ['rtx30', 'rx6000', 'rtx40', 'iris'],
		systems: ['win11', 'win10'],
		rows: {
			'End of session':
				'not seen: the viewer and its watcher stopped together (process tree ended, or Windows stopped)',
			Window: 'answering until the end'
		}
	},
	{
		crash: 'Rust panic',
		reports: 58,
		from: 26,
		to: 3,
		versions: ['0.9.15', '0.9.14'],
		cards: ['rtx30', 'rx7000', 'iris'],
		systems: ['win11', 'linux'],
		location: 'crates/aurora-viewer/src/ui/minimap.rs:412:17',
		stack: ['aurora_viewer+0x2f10c4', 'aurora_viewer+0x88a120'],
		ai: [
			'The mini-map stops the viewer after a teleport',
			'Every report stops on the same line of the mini-map.'
		],
		decided: { what: 'fixed', text: '0.9.16' }
	},
	{
		crash: 'Native exception 0xC0000005',
		reports: 47,
		from: 22,
		to: 0.8,
		versions: ['0.9.16', '0.9.15'],
		cards: ['rx7000', 'rx6000'],
		systems: ['win11'],
		stack: [
			'cardriver64+0x40835',
			'cardriver64+0x3eed3',
			'cardriver64+0x77c42',
			'kernel32+0x2dda7'
		],
		decided: { what: 'driver' }
	},
	{
		crash: 'Out of memory (1073741824 bytes)',
		reports: 39,
		from: 38,
		to: 2,
		versions: ['0.9.16', '0.9.14', '0.9.15'],
		cards: ['iris', 'rx6000'],
		systems: ['win10', 'win11'],
		stack: ['aurora_viewer+0x91b2e0', 'aurora_viewer+0x91a004', 'aurora_viewer+0x5d0c18'],
		ai: ['No memory left while textures load', 'The reports come from PCs with little memory.']
	},
	{
		crash: 'Rust panic',
		reports: 31,
		from: 30,
		to: 0.3,
		versions: ['0.9.14', '0.9.17-beta.1', '0.9.15'],
		cards: ['rtx40', 'rtx30'],
		systems: ['win11'],
		location: 'crates/aurora-net/src/caps.rs:208:9',
		stack: ['aurora_viewer+0x4b1a90'],
		ai: [
			'A login that is cut short stops the viewer',
			'Every report stops where the answer of the login is read.'
		],
		decided: { what: 'back', text: '0.9.17-beta.1' }
	},
	{
		crash: 'GPU not responding',
		reports: 24,
		from: 19,
		to: 1.5,
		versions: ['0.9.16', '0.9.15'],
		cards: ['rx7000'],
		systems: ['linux', 'win11'],
		stack: ['ntdll+0xa0d24', 'aurora_viewer+0x1f02c10', 'aurora_viewer+0x1f01b44']
	},
	{
		crash: 'Native signal SIGSEGV (11)',
		reports: 18,
		from: 24,
		to: 4,
		versions: ['0.9.16', '0.9.15'],
		cards: ['rx6000', 'rx7000'],
		systems: ['linux'],
		stack: ['aurora_viewer+0x6120b8', 'aurora_viewer+0x611f02'],
		decided: { what: 'named', text: 'Dragging a file from another program' }
	},
	{
		crash: 'GPU device lost at startup',
		reports: 12,
		from: 15,
		to: 5,
		versions: ['0.9.16'],
		cards: ['iris'],
		systems: ['win10', 'win11']
	},
	{
		crash: 'Rust panic',
		reports: 9,
		from: 6,
		to: 0.6,
		versions: ['0.9.17-beta.1'],
		cards: ['apple'],
		systems: ['mac'],
		location: 'crates/aurora-render/src/metal/surface.rs:77:21',
		stack: ['aurora_viewer+0x30bb10']
	},
	{
		crash: 'Native exception 0xC0000409',
		reports: 5,
		from: 4,
		to: 1,
		versions: ['0.9.16'],
		cards: ['rtx30'],
		systems: ['win10'],
		rows: { 'Stack walk': 'cut short: the crash handler stopped while writing it' },
		stack: ['ntdll+0x1f0c4']
	}
];

/** One of its reports, as the viewer would write it. */
function write(made: MadeUpCrash, turn: number): string {
	const pick = <T>(all: T[]) => all[turn % all.length] as T;
	const rows = {
		Version: pick(made.versions),
		Build: 'release',
		Crash: made.crash,
		'Session duration': `${String(240 + ((turn * 977) % 6800))} s`,
		System: SYSTEMS[pick(made.systems)],
		'PC memory total (MB)': pick(['32680', '16264', '65430']),
		GPU: CARDS[pick(made.cards)],
		...made.rows
	};
	const table = (all: object) =>
		Object.entries(all).map(([label, value]) => `| ${label} | ${String(value)} |`);
	const state = {
		Screen: made.crash.endsWith('startup') ? 'start' : 'world',
		'Frame rate': 38 + ((turn * 31) % 90),
		'Graphics preset': pick(['high', 'deluxe', 'high', 'medium']),
		'Memory (MB)': 3100 + ((turn * 617) % 4000),
		Objects: 2400 + ((turn * 1319) % 9000),
		Avatars: 1 + ((turn * 7) % 40),
		'Effects on (graphics switches)': pick(SETTINGS)
	};
	const stack = made.stack?.map((at, place) => `${String(place).padStart(2, '0')} ${at}`);
	return [
		'<!-- aurora-crash v1 -->',
		...table(rows),
		...(made.location ? ['### Rust panic', `Location: \`${made.location}\``] : []),
		...(stack ? ['### Stack', ...stack] : []),
		'### Modules',
		'aurora_viewer id=0A1B2C3D4E5F60718293A4B5C6D7E8F91 code=6900000Ac5e0000',
		'cardriver64 id=1234567890ABCDEF1234567890ABCDEF1 code=68A0B1C2500000',
		'### Last state',
		...table(state)
	].join('\n');
}

/** So many reports for each of these: the first ones have the most. */
function spread(names: string[], reports: number): Map<string, number> {
	const all = (names.length * (names.length + 1)) / 2;
	const counts = new Map<string, number>();
	let left = reports;
	names.forEach((name, turn) => {
		const last = turn === names.length - 1;
		const some = last ? left : Math.round((reports * (names.length - turn)) / all);
		left -= some;
		counts.set(name, (counts.get(name) ?? 0) + some);
	});
	return counts;
}

/** Puts them in the place of the ones from the edition before. */
export async function fillWithMadeUpCrashes(
	db: Database,
	personId: string | undefined,
	problem: number | undefined,
	now: number
): Promise<void> {
	await db.delete(crash).where(like(crash.signature, `${MADE_UP}%`));
	const ago = (days: number) => new Date(now - days * DAY);
	for (const [index, made] of CRASHES.entries()) {
		const { reports, from, to, ai, decided } = made;
		const sorted = Array.from({ length: TURNS }, (_, turn) => {
			const report = readReport(write(made, turn));
			if (!report) throw new Error(`No crash report: ${made.crash}`);
			return sortReport(report);
		});
		const [first] = sorted;
		if (!first) continue;
		const [group] = await db
			.insert(crash)
			.values({
				...first.group,
				signature: `${MADE_UP}${String(index)}`,
				firstAt: ago(from),
				lastAt: ago(to),
				aiTitle: ai?.[0],
				aiSays: ai?.[1],
				// The AI is never asked about them: on the test site, that would cost something.
				tries: 9
			})
			.returning({ id: crash.id });
		if (!group) continue;
		const crashId = group.id;
		const step = (from - to) / KEPT;
		await db.insert(crashReport).values(
			sorted.slice(0, Math.min(KEPT, reports)).map(({ row }, turn) => ({
				...row,
				crashId,
				createdAt: ago(to + turn * step)
			}))
		);
		await db.insert(crashCount).values(
			COUNTED.flatMap((what) => {
				const names = [...new Set(sorted.map((one) => one.names[what]))];
				return [...spread(names, reports)]
					.filter(([, count]) => count > 0)
					.map(([name, count]) => ({ crashId, what, name, reports: count }));
			})
		);
		if (decided) {
			const { what, text, toProblem } = decided;
			await db.insert(crashDecision).values({
				crashId,
				what,
				text,
				postId: toProblem ? problem : null,
				// Nobody says that one is back.
				personId: what === 'back' ? null : personId,
				createdAt: ago(to + 0.1)
			});
		}
	}
}
