// The CODEOWNERS file of a project says who has to approve a change to some of its files. The hub
// only asks whether someone has to: in this project, that is the founders.

export interface Rule {
	matches: (path: string) => boolean;
	/** A line without a name takes these files back. */
	owned: boolean;
}

const plain = (text: string) => text.replace(/[.+^${}()|[\]\\]/g, '\\$&');

/** The way of a path, as in a .gitignore file. */
function wayOf(pattern: string): RegExp {
	// Without a slash before its end, it is about every folder.
	const anchored = pattern.replace(/\/$/, '').includes('/');
	const way = pattern
		.replace(/^\//, '')
		.split(/(\*\*\/|\/\*\*$|\*|\?)/)
		.map((part) => {
			if (part === '**/') return '(?:.*/)?';
			if (part === '/**') return '/.*';
			if (part === '*') return '[^/]*';
			return part === '?' ? '[^/]' : plain(part);
		})
		.join('');
	// What it names can be a folder: then it is about all it has. "docs/*" is not about its folders.
	const rest = pattern.endsWith('/') ? '.*' : /[^*]\/\*$/.test(pattern) ? '' : '(?:/.*)?';
	return new RegExp(`^${anchored ? '' : '(?:.*/)?'}${way}${rest}$`, 'u');
}

/** The rules of the file. What cannot be read as one is passed over, as GitHub does. */
export function readOwners(text: string): Rule[] {
	return text.split(/\r?\n/).flatMap((line) => {
		const [pattern, ...names] = line
			.replace(/(^|\s)#.*$/, '')
			.trim()
			.split(/(?<!\\)\s+/);
		if (!pattern || /^!|\[/.test(pattern)) return [];
		const way = wayOf(pattern.replace(/\\ /g, ' '));
		return [{ matches: (path) => way.test(path), owned: names.length > 0 }];
	});
}

/** Someone has to approve a change to one of these files. The last rule about a file wins. */
export const isOwned = (rules: Rule[], paths: string[]): boolean =>
	paths.some((path) => rules.findLast(({ matches }) => matches(path))?.owned ?? false);
