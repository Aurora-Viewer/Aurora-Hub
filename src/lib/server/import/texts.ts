import type { BroughtPost } from '../../import.ts';

// The texts of the boards before the hub, as people write them here (docs/SPEC.md, section 12): only
// scripts/import reads this, on a PC. No name nor e-mail address is left where someone was called, and
// the pictures go beside the text, like those of any post.

/** A picture as a text had it, before anyone knows whether it is one: a film has the same address. */
export interface Found {
	text: string;
	pictures: string[];
}

export interface Around {
	/** Of the issues "#123" speaks of. Nothing on a board where a number means nothing. */
	project?: string;
	/** The names of those who wrote around it. */
	names: string[];
	/** The names someone can be called by with an "@", in small letters. */
	called?: Set<string>;
}

/** What the hub keeps of one text. The longest ones are logs, and stay whole where they were. */
export const LONGEST = 13_000;

const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]+`)/;

/** Changes what is said, and leaves the code in it as it is. */
const outsideCode = (text: string, change: (part: string) => string) =>
	text
		.split(CODE)
		.map((part, turn) => (turn % 2 === 1 ? part : change(part)))
		.join('');

/** An e-mail address. It is looked for where a word starts only: one of 80,000 letters took seconds. */
export const MAIL = /(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi;

const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const GREETING =
	'hi|hey|hello|hiya|dear|thanks|thank you|thank you so much|thx|cc|bonjour|salut|merci|coucou';

/** "Thanks Jo!" is "Thanks!", and what Jo said is what someone said. */
export function withoutNames(text: string, names: string[]): string {
	return names
		.filter((name) => name.trim().length >= 3)
		.sort((a, b) => b.length - a.length)
		.reduce((said, name) => {
			// A name that is a word like the others is one of someone only after an "@".
			const plain = /[\s._-]|\d/.test(name) || /^\p{Lu}\p{Ll}+\p{Lu}/u.test(name);
			const whole = `${plain ? '@?' : '@'}${escaped(name)}(?![\\w-])`;
			const greeted = `(?:@?${escaped(name)}|@?${escaped(name.split(/[\s._]/)[0] ?? name)})(?![\\w-])`;
			return said
				.replace(new RegExp(`(^|[\\n.!?] ?)(${GREETING}),? ${greeted}`, 'gi'), '$1$2')
				.replace(new RegExp(`(^|\\n)\\s*${whole}\\s*[,:]?[ \\t]*`, 'gi'), '$1')
				.replace(new RegExp(`(?<![\\w/@.])${whole}`, 'gi'), 'someone');
		}, text);
}

const PICTURE = /!\[([^\]\n]*)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const HTML_PICTURE = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
/** Alone on its line, GitHub shows what it is: a film, or a picture. */
const ALONE = /^[ \t]*(https:\/\/github\.com\/user-attachments\/assets\/[\w-]+)[ \t]*$/gm;

/** One or more links alone on their line: someone's screenshots, when all of them name a picture. */
const LINKS =
	/^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?((?:\[[^\]\n]*\]\(https:\/\/[^)\s]+\)[ \t,;]*)+)$/gm;
const LINK = /\[([^\]\n]*)\]\((https:\/\/[^)\s]+)\)/g;
const NAMES_A_PICTURE = /\.(?:png|jpe?g|webp|gif)$/i;

const MARKS: [RegExp, string][] = [
	[/<br\s*\/?>/gi, '\n'],
	[/<\/?(?:strong|b)\b[^>]*>/gi, '**'],
	[/<\/?(?:em|i)\b[^>]*>/gi, '*'],
	[/<\/?code\b[^>]*>/gi, '`'],
	[/<li\b[^>]*>/gi, '\n- '],
	[/<summary\b[^>]*>/gi, '\n\n**'],
	[/<\/summary>/gi, '**\n\n'],
	[/<\/?(?:p|div|ul|ol|details|h[1-6]|table|tr)\b[^>]*>/gi, '\n\n'],
	[
		/<\/?(?:span|html|body|a|li|td|th|tbody|thead|sub|sup|kbd|font|center|picture|source|video)\b[^>]*>/gi,
		''
	]
];

/** A table is a list here: each row says its first cell, then the others. */
function tablesAsLists(text: string): string {
	const cells = (line: string) =>
		line
			.trim()
			.replace(/^\||\|$/g, '')
			.split('|')
			.map((cell) => cell.trim());
	const lines = text.split('\n');
	const read: string[] = [];
	for (let at = 0; at < lines.length; at++) {
		const line = lines[at] ?? '';
		const under = lines[at + 1] ?? '';
		if (!line.includes('|') || !/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(under)) {
			read.push(line);
			continue;
		}
		for (at += 2; (lines[at] ?? '').includes('|'); at++) {
			const [first, ...others] = cells(lines[at] ?? '').filter(Boolean);
			if (first) read.push(others.length > 0 ? `- ${first}: ${others.join(' · ')}` : `- ${first}`);
		}
		at--;
	}
	return read.join('\n');
}

/** What GitHub shows instead of each address, in an answer that came by e-mail. */
const ADDRESS = '***@***.***';
/** A line with a first and a last name, and nothing else. */
const ONLY_A_NAME = /^\s*(?:\p{Lu}[\p{L}'’.-]*\s+){1,3}\p{Lu}[\p{L}'’.-]*\s*$/u;
/** Where a picture was in the e-mail, which GitHub does not have. */
const LOST_PICTURE = /\[(?:cid|image):[^\]\n]*\]/g;

/**
 * An answer by e-mail often carries the e-mail it answers, with the names of those who got it, and
 * the signature of its author: only what they said stays.
 */
export function withoutMail(typed: string): string {
	if (!typed.includes(ADDRESS)) return typed;
	const lines = typed.replace(/\r\n?/g, '\n').split('\n');
	const isQuoted = (line = '') => /^\s*>/.test(line);
	/** The other e-mail starts by who wrote it, just above its text, or by its "From", "To" and "Cc". */
	const startsOther = (at: number) => {
		if (!lines[at]?.includes(ADDRESS)) return false;
		let end = at;
		while (lines[end]?.trim() && !isQuoted(lines[end])) end++;
		const next = lines.slice(end).find((line) => line.trim());
		return isQuoted(next) || lines.slice(at + 1, end).some((line) => line.includes(ADDRESS));
	};
	let other = lines.findIndex((_, at) => startsOther(at));
	if (other === -1) other = lines.length;
	// Its first line was too long for one, or has a line of dashes above.
	else if (/^[^\p{L}]*$/u.test(lines[other]?.split(ADDRESS)[0] ?? '')) other--;
	while (/^\s*(?:[-_]{2,}.*)?$/.test(lines[other - 1] ?? 'x')) other--;
	const above = lines.slice(0, Math.max(other, 0));
	// Under what it answers, for some.
	const said = above.some((line) => line.trim())
		? above
		: lines.slice(lines.findLastIndex(isQuoted) + 1);

	const parts = said
		.join('\n')
		.replace(LOST_PICTURE, '')
		.split(/\n\s*\n/);
	const signed = parts.some((part) => part.includes(ADDRESS))
		? parts.findIndex((part) => ONLY_A_NAME.test(part))
		: -1;
	return parts
		.slice(0, signed === -1 ? undefined : signed)
		.filter((part) => !part.includes(ADDRESS))
		.join('\n\n');
}

/** A text of one of the boards, as someone would have written it on the hub. */
export function readText(typed: string, { project, names, called }: Around): Found {
	const pictures: string[] = [];
	const take = (address: string) => {
		pictures.push(address.replaceAll('&amp;', '&'));
		return '\n\n';
	};
	const said = outsideCode(typed.replace(/\r\n?/g, '\n'), (part) => {
		let text = part.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
		text = text
			.replace(HTML_PICTURE, (_, address: string) => take(address))
			.replace(PICTURE, (_, _said: string, address: string) => take(address))
			.replace(ALONE, (_, address: string) => take(address))
			.replace(LINKS, (line: string) => {
				const links = [...line.matchAll(LINK)].map(([, name = '', address = '']) => ({
					address,
					isPicture: NAMES_A_PICTURE.test(name) || NAMES_A_PICTURE.test(address)
				}));
				if (!links.every(({ isPicture }) => isPicture)) return line;
				return links.map(({ address }) => take(address)).join('');
			});
		for (const [sign, instead] of MARKS) text = text.replace(sign, instead);
		text = tablesAsLists(text)
			// A title of one's own would be larger than the one of the post.
			.replace(/^[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm, (_, title: string) => {
				return `**${title.replaceAll('**', '')}**\n`;
			})
			.replace(/^([ \t]*[-*+]) \[[ xX]\] /gm, '$1 ')
			.replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, '')
			.replace(MAIL, '…');
		if (project) {
			text = text.replace(
				/(?<![\w&/[])#(\d{2,6})\b(?!\])/g,
				`[#$1](https://github.com/${project}/issues/$1)`
			);
		}
		const all = called
			? [...text.matchAll(/@([\w-]+)/g)].flatMap(([, name]) =>
					name && called.has(name.toLowerCase()) ? [name] : []
				)
			: [];
		return withoutNames(text, [...new Set([...names, ...all])]);
	});
	return { text: tidy(said), pictures: [...new Set(pictures)] };
}

/** The start of a text that is too long, and where the rest is. */
export function shorten(text: string, address: string): string {
	if (text.length <= LONGEST) return text;
	const start = text.slice(0, LONGEST);
	const lines = start.slice(0, Math.max(start.lastIndexOf('\n'), LONGEST - 500)).trimEnd();
	// A cut in some code closes it.
	const open = (lines.match(/^\s*```/gm)?.length ?? 0) % 2 === 1;
	return `${lines}${open ? '\n```' : ''}\n\n…\n\n[The rest](${address})`;
}

const tidy = (text: string) =>
	text
		.replace(/[ \t]+$/gm, '')
		.replace(/^\*\*\s*\*\*$/gm, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

/** The parts of the forms of GitHub, by the words above each one. */
const PARTS: [keyof Form, RegExp][] = [
	['steps', /^steps to reproduce/i],
	['expected', /^expected (?:behaviou?r|result)/i],
	['actual', /^actual (?:behaviou?r|result)/i],
	['version', /^viewer version(?: and system)?/i],
	['system', /^system information/i],
	['files', /^attachments/i],
	['wanted', /^what you would like/i],
	['why', /^why it would help/i]
];
interface Form {
	steps?: string;
	expected?: string;
	actual?: string;
	version?: string;
	system?: string;
	files?: string;
	wanted?: string;
	why?: string;
	/** What is in none of them, with its title. */
	rest: string;
}

/** What people type in a box they have nothing for. */
const SAYS_NOTHING =
	/^\s*(?:_?no response_?|n\/?a|none|nothing|see (?:above|below|title)|same(?: as above)?|as above|[-.?]+)?[.!]?\s*$/i;

/** What someone filled in on GitHub, part by part. */
export function readForm(body: string): Form {
	const form: Form = { rest: '' };
	let part: keyof Form = 'rest';
	let inCode = false;
	for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
		if (/^\s*```/.test(line)) inCode = !inCode;
		const title = inCode ? undefined : /^#{2,3}[ \t]+(.+?)[ \t]*$/.exec(line)?.[1];
		if (title !== undefined) {
			const known = PARTS.find(([, words]) => words.test(title))?.[0];
			part = known && form[known] === undefined ? known : 'rest';
			if (part !== 'rest') {
				form[part] = '';
				continue;
			}
		}
		form[part] = `${form[part] ?? ''}${line}\n`;
	}
	for (const [key, text] of Object.entries(form) as [keyof Form, string][]) {
		form[key] = SAYS_NOTHING.test(text) ? '' : text.trim();
	}
	return form;
}

const joined = (parts: (string | undefined)[]) => parts.filter(Boolean).join('\n\n');

/** An issue of GitHub as a post: what went wrong first, then what was expected. */
export function readIssue(
	body: string,
	isIdea: boolean,
	around: Around
): Pick<BroughtPost, 'body' | 'steps' | 'viewer' | 'why'> & { pictures: string[] } {
	const form = readForm(body);
	const pictures: string[] = [];
	const read = (text: string | undefined) => {
		if (!text) return '';
		const found = readText(text, around);
		pictures.push(...found.pictures);
		return found.text;
	};
	const [wanted, actual, expected, rest] = [form.wanted, form.actual, form.expected, form.rest].map(
		read
	);
	const [steps, why, version, system] = [form.steps, form.why, form.version, form.system].map(read);
	const files = read(form.files);
	const said = joined([wanted, actual, rest]);
	const viewer = [version, system]
		.filter(Boolean)
		.join('\n')
		.replace(/\*\*/g, '')
		.replace(/\n{2,}/g, '\n');
	// The steps alone say what is wrong.
	const alone = !said && !expected;
	return {
		body: joined([
			alone ? steps : said,
			expected && `**Expected:** ${expected.includes('\n') ? '\n\n' : ''}${expected}`,
			!isIdea || !steps || alone ? '' : steps,
			isIdea && viewer ? viewer : '',
			isIdea ? '' : why,
			files
		]),
		...(!isIdea && steps && !alone ? { steps } : {}),
		...(!isIdea && viewer ? { viewer } : {}),
		...(isIdea && why ? { why } : {}),
		pictures: [...new Set(pictures)]
	};
}

/** The team moved some ideas from GitHub to Fider, and wrote under each one whose it was. */
export function readMoved(typed: string): { text: string; login?: string } {
	const said =
		/\n*(?:^-{3,}\s*)?^_Moved from GitHub \[#\d+\]\([^)\s]*\), posted by @([\w-]+)\._\s*$/m.exec(
			typed
		);
	return said?.[1] ? { text: typed.slice(0, said.index), login: said[1] } : { text: typed };
}

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	nbsp: '\u00a0'
};
const withoutEntities = (html: string) =>
	html
		.replace(/&#(x?)([\da-f]+);/gi, (_, hex: string, code: string) =>
			String.fromCodePoint(Number.parseInt(code, hex ? 16 : 10))
		)
		.replace(/&(\w+);/g, (whole, name: string) => ENTITIES[name] ?? whole);

const attribute = (tag: string, name: string) =>
	withoutEntities(new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? '');

/**
 * An article of the former site, whose editor wrote HTML, as the editor of the hub writes it. "fileOf"
 * gives the file of a picture. What it shows is for who cannot see it: the words under it go on a line
 * of their own.
 */
export function readArticleText(html: string, fileOf: (address: string) => string): string {
	return withoutEntities(
		html
			.replace(/\s*\n\s*/g, ' ')
			.replace(/<img\b[^>]*>/g, (tag) => {
				const says = attribute(tag, 'alt').replace(/[\\[\]]/g, '\\$&');
				return `\n\n![${says}](picture:${fileOf(attribute(tag, 'src'))})\n\n`;
			})
			.replace(/<figcaption>(.*?)<\/figcaption>/g, '\n\n*$1*\n\n')
			.replace(/<a\b[^>]*>(.*?)<\/a>/g, (tag, words: string) => {
				return `[${words}](${attribute(tag, 'href')})`;
			})
			.replace(/<\/?strong>/g, '**')
			.replace(/<\/?em>/g, '*')
			.replace(/<\/?code>/g, '`')
			.replace(/<br\s*\/?>/g, '\n')
			.replace(/<h2>/g, '\n\n## ')
			.replace(/<h[34]>/g, '\n\n### ')
			.replace(/<li>(?:<p>)?/g, '\n- ')
			.replace(/<\/li>/g, '')
			.replace(/<\/?[a-z][^>]*>/g, '\n\n')
	)
		.replace(/[ \t]+$/gm, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

/** What the column of the team's board on GitHub says of an issue. */
export function statusOf(column: string | undefined): BroughtPost['status'] {
	switch (column) {
		case 'Todo':
		case 'On hold':
			return 'planned';
		case 'In progress':
		case 'Waiting Review':
			return 'working';
		case 'Waiting for user response':
			return 'review';
		default:
			return 'new';
	}
}
