import { createHash } from 'node:crypto';
import type { CrashKind } from '../../crashes.ts';
import type { CrashReport } from './report.ts';

// Which crashes are the same one: a port of scripts/crash-triage.ps1 of Aurora Viewer, so that the hub
// and GitHub sort them alike. A title says what the viewer saw, not what happened, so it is never
// looked at. The words of the keys are those of that script.

const OWN = 'aurora_viewer';
/** The frames a signature reads. */
const SIGNED = 3;

/** Where the program was: a place in one of its files. */
interface Frame {
	module: string | undefined;
	offset: string;
	text: string;
}

/**
 * Gives the functions at a place in the viewer, the innermost first. That takes the symbols of its
 * version, from its release on GitHub: the hub does not read them yet, and does without.
 */
export type NameFrame = (address: bigint) => readonly string[] | undefined;

export interface Signature {
	/** The same for the same crash. */
	id: string;
	kind: CrashKind;
	keys: string[];
	/** Where it was, to tell it from the others of its kind. */
	place: string | null;
	/** False when too little was sent to be sure: other crashes may look the same. */
	whole: boolean;
}

const hash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);

/** The vendor and the generation of a graphics card: "NVIDIA RTX 40", "AMD integrated". */
export function familyOf(gpu = ''): string {
	if (!gpu) return 'unknown GPU';
	const end = gpu.indexOf(' (');
	const name = end > 0 ? gpu.slice(0, end) : gpu;
	const digits = (shape: RegExp) => shape.exec(name)?.slice(1) ?? [];
	// What the viewer says in place of a name.
	if (name.startsWith('no discrete GPU')) return 'no discrete GPU visible';
	const laptop = /\blaptop\b/i.test(name) ? ' laptop' : '';
	if (/\bNVIDIA\b/i.test(name)) {
		if (/\bRTX\s+A\d{3,4}\b|\bAda Generation\b|\bQuadro\b/i.test(name)) {
			return `NVIDIA RTX workstation${laptop}`;
		}
		const [line, tens] = digits(/\b(RTX|GTX)\s*(\d{2})\d{2}\b/i);
		if (line && tens) return `NVIDIA ${line.toUpperCase()} ${tens}${laptop}`;
		const [old, hundreds] = digits(/\b(RTX|GTX)\s*(\d)\d{2}\b/i);
		if (old && hundreds) return `NVIDIA ${old.toUpperCase()} ${hundreds}00${laptop}`;
		return `NVIDIA ${/\bRTX\b/i.test(name) ? 'RTX workstation' : 'other'}${laptop}`;
	}
	if (/\b(AMD|Radeon)\b/i.test(name)) {
		const [thousands] = digits(/\bRX\s*(\d)\d{3}\b/i);
		if (thousands) return `AMD RX ${thousands}000${laptop}`;
		const [hundreds] = digits(/\bRX\s*(\d)\d{2}\b/i);
		if (hundreds) return `AMD RX ${hundreds}00${laptop}`;
		if (/Radeon(\(TM\))?\s+(\d{3,4}M\s+)?Graphics|Radeon\s+\d{3,4}M\b|\bVega\b/i.test(name)) {
			return 'AMD integrated';
		}
		return `AMD other${laptop}`;
	}
	if (/\bIntel\b/i.test(name)) return /\bArc\b/i.test(name) ? 'Intel Arc' : 'Intel integrated';
	const [apple] = digits(/\bApple\s+M(\d{1,2})\b/i);
	return apple ? `Apple M${apple}` : 'other GPU';
}

function systemOf(system = ''): string {
	if (!system) return 'unknown system';
	if (/^Windows\b/i.test(system)) return 'Windows';
	if (/\bmacOS\b/i.test(system)) return 'macOS';
	return /\bLinux\b/i.test(system) ? 'Linux' : 'other system';
}

/** What the card had in hand when it was lost. */
function lossOf({ rows }: CrashReport): string {
	const work = rows['GPU work at the loss'] ?? '';
	if (rows.Crash === 'GPU device lost at startup' || work.startsWith('nothing submitted yet')) {
		return 'at startup';
	}
	if (work.includes(', a hang (')) return 'hang';
	return work.includes(', a fault in the work') ? 'fault' : 'loss not described';
}

/** The passes of a frame, as the viewer names them. */
const PASSES = [
	...['frame-start', 'shadows', 'weather-memory', 'depth', 'ssao', 'contact', 'ray-traced'],
	...['soft-shadows', 'planar-reflections', 'probe', 'impostors', 'msaa-depth', 'sky-maps'],
	...['weather-volumes', 'scene-a', 'snow', 'scene-copy', 'scene-b', 'upscaling', 'bloom', 'post']
];

/** Where in the frame the card stopped. Most reports do not say. */
function passOf({ rows }: CrashReport): string[] {
	const said = rows['GPU pass at the first loss'] ?? '';
	const [, pass = ''] = / \[([a-z-]{1,32})\]$/.exec(said) ?? [];
	if (PASSES.includes(pass)) return [`pass ${pass}`];
	return said.startsWith("after the frame's last pass, ") ? ['between frames'] : [];
}

function endOf({ rows }: CrashReport): string {
	const end = rows['End of session'] ?? '';
	if (end.includes('started again right after')) return 'system restarted';
	if (end.includes('out-of-memory killer')) return 'out-of-memory kill';
	if (end.includes('stopped together')) return 'viewer and watcher stopped together';
	const [code] = (rows['Exit code'] ?? '').split(' ');
	if (code === '0x00000001') return 'ended from outside';
	return code ? `exit code ${code}` : 'end not described';
}

function windowOf({ rows }: CrashReport): string {
	const window = rows.Window ?? '';
	if (window.startsWith('never shown')) return 'window never shown';
	if (window.startsWith('not answering')) return 'window not answering';
	return window.startsWith('answering') ? 'window answering' : 'window not described';
}

/**
 * Those whose stack never shows the cause: a lost graphics card shows its driver, and a sudden end the
 * last thing that was seen. They go together by the family of the card, how it ended, and the system.
 */
function groupOf(report: CrashReport): { kind: CrashKind; keys: string[] } | undefined {
	const { Crash: crash = '', GPU: gpu, System: system } = report.rows;
	const of = (kind: CrashKind, name: string, ...how: string[]) => ({
		kind,
		keys: [name, familyOf(gpu), ...how, systemOf(system)]
	});
	// A window that froze while Linux ran out of memory, before Linux ended the viewer.
	const outOfMemory =
		['Freeze', 'GPU not responding'].includes(crash) && endOf(report) === 'out-of-memory kill';
	if (crash === 'Unexpected shutdown' || outOfMemory) {
		return of('shutdown', 'unexpected shutdown', endOf(report), windowOf(report));
	}
	if (crash.startsWith('GPU device lost')) {
		const loss = lossOf(report);
		// At startup, no frame ran: the pass is the one of an earlier loss.
		return of(
			'gpu-lost',
			'GPU device lost',
			loss,
			...(loss === 'at startup' ? [] : passOf(report))
		);
	}
	// The script does not know these two. Their reports have no stack.
	if (crash.startsWith('Window refused')) return of('window-refused', 'window refused');
	if (crash.startsWith('Startup or event loop')) return of('start-failed', 'startup failure');
	return undefined;
}

/** Generic types and the numbers of closures change with edits that have nothing to do with a crash. */
export function stableName(name: string): string {
	let depth = 0;
	let kept = '';
	for (const sign of name) {
		if (sign === '<') depth += 1;
		else if (sign === '>' && depth > 0) depth -= 1;
		else if (depth === 0) kept += sign;
	}
	return kept
		.replace(/\(.*\)$/, '')
		.replace(/::closure\$\d+/g, '::closure')
		.trim();
}

/** What any crash goes through: the panic itself, the crash handler, and the start of the program. */
const IGNORED =
	/^(std|core|alloc|panic_unwind|backtrace|backtrace_rs)::|^__rust|^rust_(begin_unwind|panic)|^aurora_viewer::(crash|logging|allocator)::|^(mimalloc|libmimalloc_sys)::|^_?mi_|^_*scrt_|^invoke_main$|^main$|^(kernelbase|ntdll|kernel32|ucrtbase|vcruntime140)(\+0x[0-9a-f]+)?$|^\?$/i;

const readFrame = (line: string): Frame => {
	const text = line.slice(3);
	const [module, offset = '0'] = text.split('+0x');
	return { module: text === '?' ? undefined : module, offset, text };
};

/** The kind, and the word it has in a signature. */
function wordOf(crash: string): { kind: CrashKind; word: string } {
	const [, code] = /^Native exception (0x[0-9A-F]{8})$/.exec(crash) ?? [];
	if (code) return { kind: 'exception', word: code };
	const [, signal] = /^Native signal (SIG[A-Z]+)/.exec(crash) ?? [];
	if (signal) return { kind: 'signal', word: signal };
	if (crash === 'Freeze') return { kind: 'freeze', word: 'freeze' };
	if (crash === 'GPU not responding') return { kind: 'gpu-stall', word: 'gpu stall' };
	if (crash.startsWith('Out of memory')) return { kind: 'memory', word: 'oom' };
	return { kind: 'panic', word: 'panic' };
}

/** The functions the stack goes through. Nothing when no frame has a name. */
function nameFrames(frames: Frame[], first: 'exact' | 'after', name: NameFrame | undefined) {
	let named = false;
	const names = frames.flatMap(({ module, offset, text }, turn) => {
		// An address in the stack is where the function comes back to: just after its call.
		const back = turn === 0 && first === 'exact' ? 0n : 1n;
		const found = module === OWN ? name?.(BigInt(`0x${offset}`) - back) : undefined;
		if (!found) return [text.replace(/\+0x[0-9a-f]+$/i, '')];
		named = true;
		return found;
	});
	return named ? names.map(stableName).filter((one) => !IGNORED.test(one)) : undefined;
}

/** The end of a long name says more than its start. */
const short = (place: string) => (place.length > 100 ? `…${place.slice(-99)}` : place);

function readModule(report: CrashReport, module: string) {
	const line = report.modules.find((one) => one.split(' ')[0] === module) ?? '';
	return { id: / id=(\S+)/.exec(line)?.[1], code: / code=(\S+)/.exec(line)?.[1] };
}

/** The signature of a report: what tells whether two crashes are the same. */
export function signCrash(report: CrashReport, name?: NameFrame): Signature {
	const group = groupOf(report);
	if (group) {
		const { kind, keys } = group;
		const id = hash(`grouped|${keys.join('|')}`);
		return { id, kind, keys, place: keys.slice(1).join(', '), whole: true };
	}

	const { kind, word } = wordOf(report.rows.Crash ?? '');
	/** The code of an exception is not a place, but it tells as much. */
	const code = kind === 'exception' || kind === 'signal' ? word : undefined;
	const signed = (keys: string[], place: string | undefined, whole: boolean, file?: string) => ({
		// A part of a stack never joins the crashes that are known for sure.
		id: (whole ? '' : 'unsure ') + hash(`${word}|${[...keys, ...(file ? [file] : [])].join('|')}`),
		kind,
		keys,
		place: place ? short(place) + (code ? ` (${code})` : '') : (code ?? null),
		whole
	});
	const frames = (report.stacks.find(({ thread }) => !thread)?.frames ?? []).map(readFrame);
	const walk = report.rows['Stack walk'];
	/** A walk that stopped before the frames a signature reads. */
	const isWhole = (read: number) => !walk || walk === 'finished' || read >= SIGNED;

	const names = nameFrames(frames, kind === 'exception' ? 'exact' : 'after', name);
	if (names) {
		const keys = names.slice(0, SIGNED);
		return signed(keys, keys[0], isWhole(keys.length));
	}
	// Without names, the first frames of a panic are those of any panic. Where it was in the sources is
	// what tells it apart, and it stays the same from one version to the next.
	if (kind === 'panic' && report.location) {
		return signed([report.location], report.location, true);
	}

	const of = (module: string) =>
		frames
			.filter((frame) => frame.module === module)
			.slice(0, SIGNED)
			.map(({ text }) => text);
	const own = of(OWN);
	const foreign = frames.find(({ module, text }) => module && !IGNORED.test(text))?.module;
	if (own.length === 0 && foreign) {
		// The library of another program: the same place in the same file, whatever the viewer's version.
		const keys = of(foreign);
		const { id, code } = readModule(report, foreign);
		const build = id ?? (code && `code ${code.toUpperCase()}`);
		const whole = build !== undefined && isWhole(keys.length);
		return signed(keys, keys[0], whole, build && `${foreign} ${build}`);
	}
	const keys = [`unsymbolized ${readModule(report, OWN).id ?? ''}`, ...own];
	return signed(keys, own[0], isWhole(own.length));
}
