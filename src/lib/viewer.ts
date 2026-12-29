import { readTyped } from './board.ts';

// "Help > About > Copy" in Aurora gives a long text, and it says in which region the person is.
// The hub keeps what helps to find a problem, and nothing about the place. It is cut when it is
// pasted, so that people see what they send, and once more on the server.

/** The lines of that text the hub keeps. Aurora copies them in English in every language. */
const KEPT = [
	'OS version',
	'CPU',
	'Memory',
	'Graphics card',
	'Graphics driver',
	'Video memory'
] as const;
/** What someone could copy alone: never kept. */
const PLACE = /^(Grid|Region|Position|Server version)\s*:/i;
const LONGEST = 300;

/** What the hub keeps of the version someone gave, in one line. */
export function readViewer(typed: string): string {
	const lines = readTyped(typed)
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line !== '' && !PLACE.test(line));
	const [first = ''] = lines;
	const whole = /^Aurora Viewer \S/.test(first) && lines.length > 1;
	const kept = whole
		? [
				first,
				...KEPT.flatMap((label) => {
					const line = lines.find((one) => one.startsWith(`${label}: `));
					return line ? [line.slice(label.length + 2)] : [];
				})
			]
		: lines;
	return kept.join(' · ').slice(0, LONGEST);
}

/** "Aurora 0.9.15", short enough for the line under the title, when the version is all they gave. */
export function shortViewer(viewer: string | null): string | undefined {
	const version = /^(?:aurora\s*)?(?:viewer\s*)?v?(\d+(?:\.\d+)+(?:[-+][\w.+-]{1,24})?)$/i.exec(
		viewer?.trim() ?? ''
	)?.[1];
	return version && `Aurora ${version}`;
}
