import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readReport, type CrashReport } from './report.ts';

// Reports for the tests, made like those of scripts/test-crash-triage.ps1 of Aurora Viewer.

/** A whole one, as the viewer writes it. */
export const EXAMPLE = readFileSync(
	fileURLToPath(new URL('./example.txt', import.meta.url)),
	'utf8'
).replaceAll('\r', '');

export const BUILD = 'FEDCBA9876543210FEDCBA98765432101';
export const row = (label: string, value: string) => `| ${label} | ${value} |`;

export const newReport = (crash: string, stack: string[] = [], ...rows: string[]) => `
<!-- aurora-crash v1 -->
Sent from the crash window of Aurora Viewer.

| Field | Value |
|---|---|
| Version | 0.8.0 |
| Commit | abcdef0123 |
| Crash | ${crash} |
| System | Windows 11 Pro (26200, x86_64) |
| GPU | NVIDIA GeForce RTX 4070 (Vulkan, driver NVIDIA 581.57) |
${rows.join('\n')}

### Stack

\`\`\`text
${stack.join('\n')}
\`\`\`

### Modules

\`\`\`text
aurora_viewer id=${BUILD} code=6700000Ac5e0000
kernelbase id=0123456789ABCDEF0123456789ABCDEF1 code=6712ABCD3f0000
\`\`\`
`;

export function mustRead(text: string): CrashReport {
	const report = readReport(text);
	if (!report) throw new Error('No crash report');
	return report;
}
