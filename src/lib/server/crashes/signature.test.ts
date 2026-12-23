import { describe, expect, it } from 'vitest';
import { BUILD, mustRead, newReport, row } from './fixtures.ts';
import { familyOf, signCrash, stableName, type NameFrame } from './signature.ts';

// The fixtures of scripts/test-crash-triage.ps1 of Aurora Viewer. The ids are those that script gives.

const NATIVE = 'Native exception 0xC0000005';
/** What the symbols of its small made-up build say. */
const name: NameFrame = (address) => {
	const at = Number(address);
	const within = (start: number, end: number) => at >= start && at < end;
	if (within(0x1010, 0x1020)) {
		return [
			'aurora_render::cull<aurora_render::Mesh>',
			'aurora_render::draw(aurora_render::Frame*)'
		];
	}
	if (within(0x1000, 0x1040)) return ['aurora_render::draw(aurora_render::Frame*)'];
	if (within(0x2000, 0x2030)) return ['aurora_viewer::run::closure$3'];
	if (within(0x3000, 0x3010)) return ['std::panicking::panic_with_hook'];
	if (within(0x4000, 0x4010)) return ['wgpu_core::submit'];
	return at >= 0x5000 ? ['__scrt_common_main_seh'] : undefined;
};
const sign = (text: string, names?: NameFrame) => signCrash(mustRead(text), names);

const STACK = [
	'00 aurora_viewer+0x1015',
	'01 aurora_viewer+0x2011',
	'02 ?',
	'03 kernelbase+0x2dda7',
	'04 aurora_viewer+0x5003'
];
const native = newReport(NATIVE, STACK);

describe('with the names of the functions', () => {
	it('reads the first three that say something', () => {
		expect(sign(native, name)).toEqual({
			id: '7a3e666316794141',
			kind: 'exception',
			keys: ['aurora_render::cull', 'aurora_render::draw', 'aurora_viewer::run::closure'],
			place: 'aurora_render::cull (0xC0000005)',
			whole: true
		});
	});

	it('is the same for other offsets in the same functions, not for another code', () => {
		const moved = ['00 aurora_viewer+0x1016', '01 aurora_viewer+0x2021'];
		expect(sign(newReport(NATIVE, moved), name).id).toBe('7a3e666316794141');
		const other = newReport('Native exception 0xC0000094', STACK);
		expect(sign(other, name).id).not.toBe('7a3e666316794141');
	});

	it('leaves out what every panic goes through', () => {
		const stack = ['00 aurora_viewer+0x3005', '01 aurora_viewer+0x4005', '02 aurora_viewer+0x2005'];
		expect(sign(newReport('Rust panic', stack), name)).toMatchObject({
			id: '63eb33b8e862e31f',
			kind: 'panic',
			place: 'wgpu_core::submit'
		});
	});

	it.each([
		['Freeze', '8ce5e55f765af185', 'freeze'],
		['GPU not responding', '7e17c42e8222158b', 'gpu-stall']
	])('tells apart what stopped at the same place: %s', (crash, id, kind) => {
		const stack = ['00 kernelbase+0x2dda7', '01 aurora_viewer+0x1015', '02 aurora_viewer+0x2011'];
		expect(sign(newReport(crash, stack), name)).toMatchObject({ id, kind });
	});

	it('knows when memory ran out', () => {
		const stack = ['00 aurora_viewer+0x3005', '01 aurora_viewer+0x2011'];
		const text = newReport('Out of memory (70368744177664 bytes)', stack);
		expect(sign(text, name)).toMatchObject({ id: '8fcff1b64dd144c2', kind: 'memory' });
	});

	it('gives a function the same name from one build to the next', () => {
		expect(stableName('a::b<c::d<e>>::f(g::h<i>*)')).toBe('a::b::f');
		expect(stableName('a::run::closure$12')).toBe('a::run::closure');
	});
});

describe('without them', () => {
	it('reads the places in this very build', () => {
		expect(sign(native)).toMatchObject({
			id: '694d959880a45832',
			keys: [
				`unsymbolized ${BUILD}`,
				'aurora_viewer+0x1015',
				'aurora_viewer+0x2011',
				'aurora_viewer+0x5003'
			],
			place: 'aurora_viewer+0x1015 (0xC0000005)'
		});
	});

	it('knows a panic by where it is in the sources, whatever the build', () => {
		const stack = ['00 aurora_viewer+0x3005', '01 aurora_viewer+0x4005', '02 aurora_viewer+0x2005'];
		const panic = newReport('Rust panic', stack);
		expect(sign(panic).id).toBe('63583310de26d9d9');
		const at = (line: number) =>
			`${panic}\n### Rust panic\n\nLocation: \`crates/aurora-viewer/src/app.rs:${String(line)}:5\`\n`;
		const here = sign(at(12));
		expect(here).toMatchObject({ place: 'crates/aurora-viewer/src/app.rs:12:5', whole: true });
		expect(sign(at(12).replace(BUILD, 'AA')).id).toBe(here.id);
		expect(sign(at(13)).id).not.toBe(here.id);
	});

	it('knows the library of another program, whatever the build of the viewer', () => {
		const stack = [
			'00 osmimhk64+0x40835',
			'01 osmimhk64+0x3eed3',
			'02 osmimhk64+0x77c42',
			'03 osmimhk64+0x71d1c',
			'04 kernel32+0x2dda7'
		];
		const file = 'osmimhk64 id=55CE45CBC86A47389529E1ABEDFC1BE61 code=69A5F5AA11d000';
		const text = (module: string) =>
			newReport(NATIVE, stack).replace('kernelbase id', `${module}\nkernelbase id`);
		expect(sign(text(file))).toMatchObject({ id: '9c04c740c35eb958', whole: true });
		expect(sign(text(file).replace(BUILD, 'AA')).id).toBe('9c04c740c35eb958');
		expect(sign(text(file.replace(/ id=\S+/, ''))).id).toBe('04961f1f675535ee');
		// The same places can be in two different files: it stays apart.
		expect(sign(text('osmimhk64'))).toMatchObject({
			id: expect.stringMatching(/^unsure /) as string,
			whole: false
		});
	});

	it('knows its build when only the system is in the stack', () => {
		const text = newReport(NATIVE, ['00 kernelbase+0x1234', '01 ntdll+0x7ee4c']);
		expect(sign(text)).toMatchObject({ id: 'dee093682d3837ca', place: '0xC0000005' });
	});
});

describe('a stack that was cut short', () => {
	const cut = row('Stack walk', 'cut short: the crash handler stopped while writing it');
	const few = ['00 ?', '01 aurora_viewer+0x2011'];

	it('never joins the crashes that are known for sure', () => {
		const sure = sign(newReport(NATIVE, few, row('Stack walk', 'finished')), name);
		const unsure = sign(newReport(NATIVE, few, cut), name);
		expect(sure.whole).toBe(true);
		expect(sign(newReport(NATIVE, few), name).id).toBe(sure.id);
		expect(unsure).toMatchObject({ id: `unsure ${sure.id}`, whole: false });
		expect(sign(newReport(NATIVE, few, cut)).whole).toBe(false);
	});

	it('is as good as another when the frames that count are there', () => {
		const early = row('Stack walk', 'stopped early: a frame base outside the stack');
		expect(sign(newReport(NATIVE, STACK, early), name).id).toBe('7a3e666316794141');
		expect(sign(newReport(NATIVE, STACK, early)).id).toBe('694d959880a45832');
	});
});

describe('a lost graphics card', () => {
	const HANG = row(
		'GPU work at the loss',
		'last submission frame 601, 1.101 s before, not finished, frame 599 finished 1.103 s before, a hang (the driver reset the card while that frame ran); noticed after about 1 s (detection latency; actual hang duration unknown)'
	);
	const pass = (said: string) => row('GPU pass at the first loss', said);
	const lost = (...rows: string[]) => sign(newReport('GPU device lost', [], ...rows));

	it('goes by the family of the card, how it was lost, and the system', () => {
		expect(lost(HANG)).toEqual({
			id: '3f7d517a57841da2',
			kind: 'gpu-lost',
			keys: ['GPU device lost', 'NVIDIA RTX 40', 'hang', 'Windows'],
			place: 'NVIDIA RTX 40, hang, Windows',
			whole: true
		});
		const other = newReport('GPU device lost', ['00 aurora_viewer+0x2011'], HANG)
			.replace('0.8.0', '0.9.6')
			.replace(
				'RTX 4070 (Vulkan, driver NVIDIA 581.57)',
				'RTX 4060 Ti (Vulkan, driver NVIDIA 621.14)'
			);
		expect(sign(other).id).toBe('3f7d517a57841da2');
	});

	it('tells how it was lost', () => {
		const fault = 'a fault in the work of that frame (not a hang)';
		const work = `last submission frame 12, 0.008 s before, not finished, frame 11 finished 0.009 s before, ${fault}`;
		expect(lost(row('GPU work at the loss', work)).keys[2]).toBe('fault');
		expect(lost().keys[2]).toBe('loss not described');
		const started = row('GPU work at the loss', 'nothing submitted yet (lost while starting)');
		expect(lost(started).id).toBe('0ae60fb6c6db81c5');
		expect(sign(newReport('GPU device lost at startup')).id).toBe('0ae60fb6c6db81c5');
		expect(lost(started, pass('the ray-traced passes [ray-traced]')).id).toBe('0ae60fb6c6db81c5');
	});

	it('goes by the pass too, when the report names one', () => {
		expect(lost(HANG, pass('the ray-traced passes [ray-traced]'))).toMatchObject({
			id: '0154b24e8ba10a33',
			keys: ['GPU device lost', 'NVIDIA RTX 40', 'hang', 'pass ray-traced', 'Windows']
		});
		const brackets = 'scene pass A (sky, terrain, objects, far terrain) [scene-a]';
		expect(lost(HANG, pass(brackets)).keys[3]).toBe('pass scene-a');
		const between =
			"after the frame's last pass, or at the next frame's start (the markers cannot tell which)";
		expect(lost(HANG, pass(between)).keys[3]).toBe('between frames');
	});

	it.each([
		'asked for; the driver does not offer them',
		'none: no pass had finished',
		'the ray-traced passes [evil]',
		'the ray-traced passes [RAY-TRACED]',
		'<img src=x> [ray-traced] x'
	])('has no pass in "%s"', (said) => {
		expect(lost(HANG, pass(said)).id).toBe('3f7d517a57841da2');
	});
});

describe('a sudden end', () => {
	const ended = (...rows: string[]) => sign(newReport('Unexpected shutdown', [], ...rows));
	const KILLED = 'seen in the kernel log: the out-of-memory killer ended the viewer';

	it('goes by how it ended and by its window', () => {
		const together =
			'not seen: the viewer and its watcher stopped together (process tree ended, or Windows stopped)';
		const answering = row('Window', 'answering until the end');
		expect(ended(row('End of session', together), answering).id).toBe('d7db03c70f2a3eb3');
		const outside = '0x00000001 (ended from outside, as by Task Manager, or exit(1))';
		expect(ended(row('Exit code', outside), row('Window', 'never shown')).keys.slice(2)).toEqual([
			'ended from outside',
			'window never shown',
			'Windows'
		]);
	});

	it('is the same with the meaning of its code or without it, and when it answered again', () => {
		const code = (said: string) => row('Exit code', said);
		const hung = ended(
			code('0xCFFFFFFF (ended by Windows as not responding)'),
			row('Window', 'answering until the end')
		);
		const again = 'answering again 1 s before the end, after not answering for about 12 s';
		expect(hung.keys[2]).toBe('exit code 0xCFFFFFFF');
		expect(ended(code('0xCFFFFFFF'), row('Window', again)).id).toBe(hung.id);
	});

	it('takes in a window that froze before the system ended the viewer for its memory', () => {
		const rows = [row('End of session', KILLED), row('Window', 'not answering for the last 30 s')];
		const stack = ['00 aurora_viewer+0x3005'];
		expect(sign(newReport('Freeze', stack, ...rows))).toMatchObject({
			id: '3eb0a0d7b3dd22c2',
			kind: 'shutdown'
		});
		const group = `${KILLED} at its memory limit (control group)`;
		expect(ended(row('End of session', group)).keys[2]).toBe('out-of-memory kill');
	});
});

it.each([
	['NVIDIA GeForce RTX 3060 Ti (Vulkan, driver NVIDIA 621.14, memory 8192 MB)', 'NVIDIA RTX 30'],
	['NVIDIA GeForce RTX 4060 Laptop GPU (Vulkan)', 'NVIDIA RTX 40 laptop'],
	['NVIDIA GeForce GTX 1660 SUPER', 'NVIDIA GTX 16'],
	['NVIDIA GeForce GTX 960', 'NVIDIA GTX 900'],
	['NVIDIA RTX A4500', 'NVIDIA RTX workstation'],
	['NVIDIA RTX 2000 Ada Generation', 'NVIDIA RTX workstation'],
	['AMD Radeon RX 9070 XT (Vulkan, driver AMD proprietary driver 26.10.2)', 'AMD RX 9000'],
	['AMD Radeon RX 580 Series', 'AMD RX 500'],
	['AMD Radeon(TM) Graphics (Vulkan)', 'AMD integrated'],
	['AMD Radeon 780M Graphics', 'AMD integrated'],
	['Intel(R) Iris(R) Xe Graphics', 'Intel integrated'],
	['Intel(R) Arc(TM) A770 Graphics', 'Intel Arc'],
	['Apple M2 Pro', 'Apple M2'],
	['no discrete GPU visible to Vulkan on a hybrid PC', 'no discrete GPU visible'],
	['', 'unknown GPU'],
	['Some Card 9000', 'other GPU']
])('the family of "%s" is %s', (card, family) => {
	expect(familyOf(card)).toBe(family);
});
