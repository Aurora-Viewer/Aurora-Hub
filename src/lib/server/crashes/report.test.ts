import { describe, expect, it } from 'vitest';
import { EXAMPLE, mustRead, newReport, row } from './fixtures.ts';
import { readReport, withoutPeople, writeReport } from './report.ts';

describe('a crash report', () => {
	it('is read whole', () => {
		const report = mustRead(EXAMPLE);
		expect(report.rows).toMatchObject({
			Version: '0.9.17',
			Crash: 'Native exception 0xC0000005',
			System: 'Windows 11 Pro (26200, x86_64)',
			'Stack walk': 'finished'
		});
		expect(Object.keys(report.rows)).toHaveLength(13);
		expect(report.stacks).toEqual([
			{ thread: undefined, frames: expect.arrayContaining(['00 aurora_viewer+0x1b2c3d4']) as [] }
		]);
		expect(report.modules).toHaveLength(3);
		expect(report.last.size).toBe(13);
		expect(report.warnings).toHaveLength(2);
	});

	it('says the same once it is written again', () => {
		const written = writeReport(mustRead(EXAMPLE));
		expect(writeReport(mustRead(written))).toBe(written);
		expect(mustRead(written)).toEqual(mustRead(EXAMPLE));
	});

	it('is one only with its marker, a version and a kind the viewer knows', () => {
		expect(readReport('Hello')).toBeUndefined();
		expect(readReport(EXAMPLE.replace('<!-- aurora-crash v1 -->', ''))).toBeUndefined();
		expect(readReport(EXAMPLE.replace('| 0.9.17 |', '| soon |'))).toBeUndefined();
		expect(readReport(newReport('Bad mood'))).toBeUndefined();
		expect(readReport(newReport('Out of memory (lots bytes)'))).toBeUndefined();
	});

	it('starts at its marker and ends where the triage of GitHub starts', () => {
		const pasted = `${row('Version', '1.2.3')}\n\n${EXAMPLE}\n<!-- crash-triage:start -->\n### Modules\n\`\`\`text\nextra id=00\n\`\`\``;
		const report = mustRead(pasted);
		expect(report.rows.Version).toBe('0.9.17');
		expect(report.modules).toHaveLength(3);
	});

	it('loses what the viewer never writes', () => {
		const stack = [
			'00 aurora_viewer+0x1000',
			'01 evil`name+0x10',
			'02 aurora_viewer+0xZZ',
			'03 x+0x1 ; rm'
		];
		const text = newReport(
			'Rust panic',
			stack,
			row('Risk factors', '<img src=x>'),
			row('Name', 'Me')
		);
		const report = mustRead(`${text}\n### Diary\n\nDear diary\n`);
		expect(report.stacks[0]?.frames).toEqual(['00 aurora_viewer+0x1000']);
		expect(Object.keys(report.rows)).toEqual(['Version', 'Commit', 'Crash', 'System', 'GPU']);
		expect(writeReport(report)).not.toMatch(/img|Name|diary/i);
	});

	it('keeps the rows with a shape of their own, and no other words in them', () => {
		const said = [
			row('End of session', 'not seen: Windows started again right after (system crash)'),
			row('GPU errors', 'out-of-memory in Device::create_bind_group (x12), …'),
			row(
				'OS GPU reset records',
				'collected: ok; observed: Display 4101 at 2026-11-04T10:00:00+00:00'
			),
			row('Overlay hooks', "RivaTuner (MSI Afterburner's on-screen display), RTSSHooks64.dll"),
			row('Window', 'open to the public')
		];
		const { rows } = mustRead(newReport('GPU device lost', [], ...said));
		expect(rows['End of session']).toContain('started again right after');
		expect(rows['GPU errors']).toContain('create_bind_group');
		expect(rows['OS GPU reset records']).toContain('T10:00:00+00:00');
		expect(rows['Overlay hooks']).toContain('RTSSHooks64.dll');
		expect(rows.Window).toBeUndefined();
	});

	it('is never longer than what the viewer writes', () => {
		const many = Array.from({ length: 99 }, () => '00 aurora_viewer+0x1000');
		expect(mustRead(newReport('Freeze', many)).stacks[0]?.frames).toHaveLength(40);
		const stacks = `${newReport('Freeze')}\n### Stack\n\`\`\`text\n00 a+0x1\n\`\`\``;
		expect(mustRead(stacks).stacks).toHaveLength(1);
		const long = newReport('Freeze', [], row('GPU errors', 'a'.repeat(5000)));
		expect(mustRead(long).rows['GPU errors']).toBeUndefined();
	});

	it('is read fast, whatever is sent', () => {
		const start = performance.now();
		for (const one of ['/', 'a', '1.', ':', '@', ' ', '| ', 'a,', '/home/']) {
			readReport(`${newReport('Freeze')}\n${one.repeat(32_000 / one.length)}`);
			readReport(newReport('Freeze', [], ...Array<string>(12).fill(one.repeat(2400 / one.length))));
		}
		expect(performance.now() - start).toBeLessThan(2000);
	});
});

describe('the second net', () => {
	it.each([
		['read C:\\Users\\Some Body\\AppData\\x.dll', 'read C:[removed]'],
		['at /home/somebody/aurora', 'at [removed]'],
		['mail to some.body@mail.example now', 'mail to [removed] now'],
		['from 192.168.1.24:80', 'from [removed]:80'],
		['from fe80::1ff:fe23:4567:890a here', 'from [removed] here']
	])('takes a person out of "%s"', (said, left) => {
		expect(withoutPeople(said)).toBe(left);
	});

	it.each([
		'| GPU | Intel(R) UHD Graphics 770 (Vulkan, driver Intel Corporation 32.0.101.244) |',
		'31.0.101.5333',
		'-12 s | WARN | aurora_net::caps | timeout (x3)',
		'-12 s | WARN | serde::de::fade | timeout',
		'Display 4101 at 2026-11-04T10:00:00+00:00',
		'Location: `crates/aurora-viewer/src/ui/homepage.rs:120:5`'
	])('leaves "%s" as it is', (said) => {
		expect(withoutPeople(said)).toBe(said);
	});

	it('is there for a report too', () => {
		const text = newReport('Rust panic', [], row('GPU errors', 'x in /home/somebody/a (x2)'));
		const { rows, location } = mustRead(
			`${text}\n### Rust panic\n\nLocation: \`home/me/home/somebody/x.rs:1:2\`\n`
		);
		expect(rows['GPU errors']).toBe('x in [removed]');
		expect(location).toBeUndefined();
	});
});
