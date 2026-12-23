import { LONGEST_STEP, MOST_STEPS, type TestStep } from './tests.ts';
import { plainText } from './writing/written.ts';

// What a pull request of the viewer says of how to test it: its section "How to test", with numbered
// steps, and after each one a line that starts with "Expect:". The project asks for that form.

export interface HowToTest {
	/** None when the section is not there, or says that there is nothing to test. */
	steps: TestStep[];
	/** There were more of them than a test can have. */
	cut: boolean;
}

const TITLE = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*(?:```|~~~)/;
const STEP = /^(\s*)\d{1,3}[.)]\s+(.*)$/;
const ITEM = /^([-*+]|\d{1,3}[.)])\s+(.*)$/;
const EXPECT = /^(?:[-*+]\s+)?[*_]*expect(?:ed(?:\s+results?)?)?[*_]*\s*:[*_]*\s*(.*)$/i;

/** The lines under the title "How to test", up to the next title that is as big. */
function sectionOf(text: string): string[] {
	const found: string[] = [];
	let level = 0;
	let fenced = false;
	for (const line of text.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
		if (FENCE.test(line)) fenced = !fenced;
		const [, signs = '', title = ''] = (!fenced && TITLE.exec(line)) || [];
		if (level > 0) {
			if (signs && signs.length <= level) break;
			found.push(line);
		} else if (/^how to test\b/i.test(title)) level = signs.length;
	}
	return found;
}

/** Plain words, no longer than a step can be. Only a list inside it goes to a new line. */
function words(lines: string[]): string {
	let text = '';
	for (const line of lines) {
		const [, sign, item = ''] = ITEM.exec(line) ?? [];
		text += sign ? `\n${sign} ${plainText(item)}` : ` ${plainText(line)}`;
	}
	text = text.replace(/ +/g, ' ').trim();
	return text.length > LONGEST_STEP ? `${text.slice(0, LONGEST_STEP - 1)}…` : text;
}

export function readHowToTest(text: string): HowToTest {
	const read: { text: string[]; expect: string[] }[] = [];
	let into: string[] | undefined;
	let margin = 0;
	for (const line of sectionOf(text)) {
		const [, space = '', step] = STEP.exec(line) ?? [];
		// A list inside a step is part of it.
		if (step !== undefined && (read.length === 0 || space.length <= margin)) {
			margin = Math.max(margin, space.length);
			const next = { text: [step], expect: [] };
			read.push(next);
			into = next.text;
			continue;
		}
		const last = read.at(-1);
		if (!last || !line.trim()) continue;
		const [, expect] = EXPECT.exec(line.trim()) ?? [];
		if (expect !== undefined) into = last.expect;
		into?.push(expect ?? line.trim());
	}
	const steps = read
		.map((one) => ({ text: words(one.text), expect: words(one.expect) }))
		.filter((one) => one.text);
	return { steps: steps.slice(0, MOST_STEPS), cut: steps.length > MOST_STEPS };
}

/** Its title without what is there for the project: "fix(chat): keep the size" is "Keep the size". */
export function readPullTitle(title: string): string {
	const text = title.replace(/^[a-z]+(?:\([^)]*\))?!?:\s+/, '');
	return text.charAt(0).toUpperCase() + text.slice(1);
}
